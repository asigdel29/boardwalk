// Tests of the relay: the rules of a world, the trusted origins, and a full world over real connections.
package main

import (
	"bytes"
	"context"
	"crypto/tls"
	"encoding/binary"
	"net"
	"net/http"
	"slices"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/quic-go/webtransport-go"
)

// TestStore checks that bad and late packets change nothing, and that sequence numbers may wrap around.
func TestStore(t *testing.T) {
	w := &world{}
	g, slot, _ := w.join()
	send := func(seq, fill byte) {
		w.store(g, append([]byte{seq}, bytes.Repeat([]byte{fill}, stateSize-1)...))
	}
	w.store(g, []byte{1, 2, 3})
	if g.here {
		t.Fatal("a short packet made the guest visible")
	}
	send(254, 1)
	send(253, 2)
	if g.state[0] != 1 {
		t.Fatal("a late packet replaced a newer state")
	}
	send(3, 3)
	if g.state[0] != 3 {
		t.Fatal("a sequence number after the wrap was refused")
	}
	g.heard = time.Now().Add(-forget)
	send(2, 3)
	if g.seq != 2 {
		t.Fatal("a state after a long silence was refused")
	}
	w.broadcast(7)
	got := (<-g.news).packet(slot)
	want := append([]byte{byte(slot), 7, byte(slot)}, bytes.Repeat([]byte{3}, stateSize-1)...)
	if !bytes.Equal(got, want) {
		t.Fatalf("snapshot %v, want %v", got, want)
	}
}

// TestLobby checks that a full world sends the next guest to another world, and that the lobby has an end.
func TestLobby(t *testing.T) {
	l := &lobby{}
	for i := range maxGuests * maxWorlds {
		w, _, slot, ok := l.join()
		if !ok || w != &l.worlds[i/maxGuests] || slot != i%maxGuests {
			t.Fatalf("guest %d got slot %d, %v", i, slot, ok)
		}
	}
	if _, _, _, ok := l.join(); ok {
		t.Fatal("a full lobby took one more guest")
	}
	l.worlds[2].leave(5)
	if w, _, slot, ok := l.join(); !ok || w != &l.worlds[2] || slot != 5 {
		t.Fatal("a free slot was not used again")
	}
}

// TestAdmit checks that one address cannot take all places, and that its places come back.
func TestAdmit(t *testing.T) {
	l := &lobby{limit: 3}
	home, other := network("[2001:db8:1:2::9]:50000"), network("203.0.113.7:50000")
	if home != network("[2001:db8:1:2:ffff::1]:60000") || home == other {
		t.Fatalf("networks %v and %v", home, other)
	}
	for range l.limit {
		if !l.admit(home) {
			t.Fatal("a guest below the limit was refused")
		}
	}
	if l.admit(home) || !l.admit(other) {
		t.Fatal("the limit must hold for one address and not for the others")
	}
	l.release(home)
	if !l.admit(home) {
		t.Fatal("a place did not come back")
	}
}

// TestTogether lets guests move, come and go at the same time, next to a guest that reads nothing. It checks three things.
// Nothing blocks for ever. A snapshot has each state that was complete before its start, and no state from later
// (so the states are linearizable). And every slot and every place of an address comes back.
func TestTogether(t *testing.T) {
	const movers, steps = 8, 20000
	l := &lobby{limit: maxGuests}
	w := &l.worlds[0]
	stuck, _, _ := w.join()
	var begun, done [movers]atomic.Uint32
	var moving, churning sync.WaitGroup
	var ended atomic.Bool
	watcher, _, _ := w.join()
	for i := range movers {
		g, _, _ := w.join()
		moving.Go(func() {
			for n := uint32(1); n <= steps; n++ {
				begun[i].Store(n)
				w.store(g, binary.BigEndian.AppendUint32([]byte{byte(n), 0, 0, 0, 0, 0}, n))
				done[i].Store(n)
			}
		})
	}
	for range 4 {
		churning.Go(func() {
			from := network("203.0.113.7:50000")
			for !ended.Load() {
				if !l.admit(from) {
					t.Error("a place of an address did not come back")
					return
				}
				home, g, slot, _ := l.join()
				home.store(g, make([]byte, stateSize))
				home.leave(slot)
				l.release(from)
			}
		})
	}
	looks := 0
	finished := make(chan struct{})
	go func() {
		defer close(finished)
		go func() { moving.Wait(); ended.Store(true) }()
		for last := false; !last; {
			last = ended.Load()
			var floor [movers]uint32
			for i := range floor {
				floor[i] = done[i].Load()
			}
			w.broadcast(0)
			body := (<-watcher.news).body
			for at := 0; at < len(body); at += stateSize {
				// The first two slots belong to the guest that reads nothing and to the watcher.
				i := int(body[at]) - 2
				if i >= movers {
					continue
				}
				looks++
				if n := binary.BigEndian.Uint32(body[at+stateSize-4:]); n < floor[i] || n > begun[i].Load() {
					t.Errorf("mover %d: state %d is not between %d and %d", i, n, floor[i], begun[i].Load())
				}
			}
		}
		churning.Wait()
	}()
	select {
	case <-finished:
	case <-time.After(20 * time.Second):
		t.Fatal("the relay stands still")
	}
	if looks < 1000 || len(stuck.news) != 1 {
		t.Fatalf("the test looked at %d states only", looks)
	}
	here := 0
	for _, g := range w.guests {
		if g != nil {
			here++
		}
	}
	if here != movers+2 || len(l.crowd) != 0 {
		t.Fatalf("%d guests and %d addresses stayed", here, len(l.crowd))
	}
}

// TestIsTrusted checks which web origins may connect.
func TestIsTrusted(t *testing.T) {
	for origin, want := range map[string]bool{
		"http://localhost:5180": true, "http://127.0.0.1:5180": true, "https://city.example": true,
		"": false, "null": false, "https://evil.example": false, "https://localhost.evil.example": false, "https://evil.example/localhost": false,
	} {
		if got := isTrusted(origin, "https://city.example"); got != want {
			t.Errorf("isTrusted(%q) = %v", origin, got)
		}
	}
}

// TestFullWorld connects 100 guests, lets each of them move at 20 Hz, and checks that all of them see all
// others, how old the states are on arrival, and that an untrusted origin gets no connection.
func TestFullWorld(t *testing.T) {
	certificate, err := newCertificate()
	if err != nil {
		t.Fatal(err)
	}
	socket, err := net.ListenPacket("udp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	rooms := &lobby{limit: maxGuests}
	go rooms.run()
	server := newServer(rooms, certificate, func(r *http.Request) bool { return isTrusted(r.Header.Get("Origin"), "") })
	go server.Serve(socket)
	defer server.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	dial := func(origin string) (*webtransport.Session, error) {
		// The test trusts its own certificate; a browser checks the hash.
		transport := &webtransport.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true, NextProtos: []string{"h3"}}}
		_, session, err := transport.Dial(ctx, "https://"+socket.LocalAddr().String()+"/world", http.Header{"Origin": {origin}})
		return session, err
	}
	if _, err := dial("https://evil.example"); err == nil {
		t.Fatal("an untrusted origin got a connection")
	}

	start := time.Now()
	var mu sync.Mutex
	var ages []time.Duration
	var all sync.WaitGroup
	for range maxGuests {
		// The listener refuses connections when too many arrive at the same moment.
		time.Sleep(5 * time.Millisecond)
		all.Go(func() {
			session, err := dial("http://localhost:5180")
			for err != nil && ctx.Err() == nil {
				// A busy computer loses packets of a new connection. The page then calls again, and so does this guest.
				session, err = dial("http://localhost:5180")
			}
			if err != nil {
				t.Error(err)
				return
			}
			// Guests stay until the end of the test, because a slower one still has to see the full world.
			t.Cleanup(func() { _ = session.CloseWithError(0, "") })
			go func() {
				for seq := byte(0); ctx.Err() == nil && session.Context().Err() == nil; seq++ {
					// The state carries its time of departure in milliseconds.
					now := uint32(time.Since(start).Milliseconds())
					_ = session.SendDatagram([]byte{seq, byte(now), byte(now >> 8), 0, 0, 0, 0, 0, 0, 0})
					time.Sleep(tickTime)
				}
			}()
			full := 0
			for full < 60 {
				packet, err := session.ReceiveDatagram(ctx)
				if err != nil {
					t.Error(err)
					return
				}
				if len(packet) < headerSize+maxGuests*stateSize {
					continue
				}
				full++
				now := time.Since(start)
				mu.Lock()
				for at := headerSize; at < len(packet); at += stateSize {
					sent := time.Duration(uint32(packet[at+1])|uint32(packet[at+2])<<8) * time.Millisecond
					ages = append(ages, now-sent)
				}
				mu.Unlock()
			}
		})
	}
	all.Wait()
	if len(ages) == 0 {
		t.Fatal("no guest saw the full world")
	}
	slices.Sort(ages)
	median, late := ages[len(ages)/2], ages[len(ages)*99/100]
	t.Logf("%d states; age on arrival: median %v, 99th percentile %v", len(ages), median, late)
	if late > 250*time.Millisecond {
		t.Errorf("states arrive too late: 99th percentile %v", late)
	}
}
