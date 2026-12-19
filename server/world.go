// Worlds of the relay: the guests in each of them, their last states, and the snapshots that they get.
package main

import (
	"net/netip"
	"slices"
	"sync"
	"time"
)

const (
	// maxGuests is the number of guests in one world; the slot of a guest fits in one byte.
	maxGuests = 100

	// maxWorlds limits the memory and the traffic of the relay.
	maxWorlds = 10

	// maxFromAddress is the number of guests from one address, enough for a school or an office.
	maxFromAddress = 40

	// stateSize is the length of a state: a sequence number, the place, the heading and the pose.
	// The relay does not read more than the sequence number; src/net.ts has the full layout.
	stateSize = 10

	// headerSize is the length of the start of a snapshot: the slot of the receiver and the tick.
	headerSize = 2

	// forget is the silence after which the sequence numbers may have gone around, so that any packet is new.
	forget = 3 * time.Second
)

// guest is one connected player. The mutex of its world protects its fields, except the channel.
type guest struct {
	// state is the last state without its sequence number.
	state [stateSize - 1]byte
	// seq is the sequence number of the last state.
	seq byte
	// heard is the time of the last state.
	heard time.Time
	// here is true after the first state, when the others can see the guest.
	here bool
	// news carries the next snapshot body to the writer of the guest; a slow guest misses some of them.
	news chan snapshot
}

// snapshot is the state of a world at one tick. All writers share the body, so nobody may change it.
type snapshot struct {
	tick byte
	body []byte
}

// packet gives the bytes of the snapshot for the guest in a slot.
func (s snapshot) packet(slot int) []byte {
	return slices.Concat([]byte{byte(slot), s.tick}, s.body)
}

// world is a group of guests that see each other.
type world struct {
	mu     sync.Mutex
	guests [maxGuests]*guest
}

// join gives a free slot to a new guest, or returns false when the world is full.
func (w *world) join() (*guest, int, bool) {
	w.mu.Lock()
	defer w.mu.Unlock()
	slot := slices.Index(w.guests[:], nil)
	if slot < 0 {
		return nil, 0, false
	}
	g := &guest{news: make(chan snapshot, 1)}
	w.guests[slot] = g
	return g, slot, true
}

// leave frees the slot of a guest.
func (w *world) leave(slot int) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.guests[slot] = nil
}

// store keeps the state of a guest; it ignores packets of a wrong length and packets that arrive too late.
func (w *world) store(g *guest, packet []byte) {
	if len(packet) != stateSize {
		return
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	if g.here && int8(packet[0]-g.seq) <= 0 && time.Since(g.heard) < forget {
		return
	}
	g.seq = packet[0]
	g.heard = time.Now()
	g.here = true
	copy(g.state[:], packet[1:])
}

// broadcast offers the states of all guests to each guest.
func (w *world) broadcast(tick byte) {
	w.mu.Lock()
	defer w.mu.Unlock()
	var body []byte
	for slot, g := range w.guests {
		if g != nil && g.here {
			body = append(body, byte(slot))
			body = append(body, g.state[:]...)
		}
	}
	for _, g := range w.guests {
		if g == nil {
			continue
		}
		select {
		case g.news <- snapshot{tick, body}:
		default:
		}
	}
}

// lobby holds all worlds and fills them in order.
type lobby struct {
	worlds [maxWorlds]world
	// limit is the number of guests that one address may have.
	limit int
	mu    sync.Mutex
	// crowd is the number of guests from each address; the mutex protects it.
	crowd map[netip.Prefix]int
}

// admit counts a new guest from an address, or returns false when too many are here from that address already.
// Without this limit, one visitor could take the places in all worlds.
func (l *lobby) admit(from netip.Prefix) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.crowd[from] >= l.limit {
		return false
	}
	if l.crowd == nil {
		l.crowd = map[netip.Prefix]int{}
	}
	l.crowd[from]++
	return true
}

// release forgets one guest from an address.
func (l *lobby) release(from netip.Prefix) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.crowd[from]--
	if l.crowd[from] == 0 {
		delete(l.crowd, from)
	}
}

// network gives the address of a connection; one home usually owns all IPv6 addresses with the same first 64 bits.
func network(remote string) netip.Prefix {
	at, err := netip.ParseAddrPort(remote)
	if err != nil {
		return netip.Prefix{}
	}
	address := at.Addr().Unmap()
	bits := 64
	if address.Is4() {
		bits = 32
	}
	prefix, _ := address.Prefix(bits)
	return prefix
}

// join puts a new guest in the first world with a free slot, or returns false when all worlds are full.
func (l *lobby) join() (*world, *guest, int, bool) {
	for i := range l.worlds {
		w := &l.worlds[i]
		if g, slot, ok := w.join(); ok {
			return w, g, slot, true
		}
	}
	return nil, nil, 0, false
}
