// Relay for the guests of the city: it takes the state of each player and sends the states of a world to everybody in it.
// It uses WebTransport datagrams, keeps nothing on disk and knows no accounts.
package main

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"flag"
	"log"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"time"

	"github.com/quic-go/quic-go"
	"github.com/quic-go/quic-go/http3"
	"github.com/quic-go/webtransport-go"
)

const (
	// tickTime is the time between two snapshots.
	tickTime = 50 * time.Millisecond

	// silence is the time after which a guest without packets has left.
	silence = 10 * time.Second

	// certificateLife is the longest life that browsers accept for a certificate that they check by its hash.
	// ponytail: the relay makes one certificate at its start, so it needs a restart in this time.
	certificateLife = 14 * 24 * time.Hour
)

func main() {
	address := flag.String("addr", "127.0.0.1:4433", "address for WebTransport (UDP) and for the certificate hash (TCP)")
	origin := flag.String("origin", "", "web origin that may connect, in addition to localhost")
	certFile := flag.String("cert", "", "certificate file for a public address; without it, the relay makes one for this computer")
	keyFile := flag.String("key", "", "key file of the certificate")
	flag.Parse()
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))

	certificate, err := newCertificate()
	if *certFile != "" {
		certificate, err = tls.LoadX509KeyPair(*certFile, *keyFile)
	}
	if err != nil {
		log.Fatalf("certificate: %v", err)
	}
	trusted := func(r *http.Request) bool { return isTrusted(r.Header.Get("Origin"), *origin) }
	rooms := &lobby{limit: maxFromAddress}
	go rooms.run()

	server := newServer(rooms, certificate, trusted)
	server.H3.Addr = *address
	if *certFile == "" {
		go func() { log.Fatalf("hash: %v", serveHash(*address, certificate, trusted)) }()
	}
	log.Printf("relay on %s", *address)
	log.Fatalf("relay: %v", server.ListenAndServe())
}

// newServer makes the WebTransport server for the guests of a lobby.
func newServer(rooms *lobby, certificate tls.Certificate, trusted func(*http.Request) bool) *webtransport.Server {
	mux := http.NewServeMux()
	server := &webtransport.Server{
		H3: &http3.Server{
			Handler:    mux,
			TLSConfig:  http3.ConfigureTLSConfig(&tls.Config{Certificates: []tls.Certificate{certificate}}),
			QUICConfig: &quic.Config{MaxIdleTimeout: silence, MaxIncomingStreams: 4, MaxIncomingUniStreams: 8},
		},
		CheckOrigin: trusted,
	}
	mux.HandleFunc("/world", func(w http.ResponseWriter, r *http.Request) { rooms.serve(server, w, r) })
	return server
}

// run sends the snapshots of all worlds until the program ends.
func (l *lobby) run() {
	tick := byte(0)
	for range time.Tick(tickTime) {
		tick++
		for i := range l.worlds {
			l.worlds[i].broadcast(tick)
		}
	}
}

// serve connects one guest with a world until the guest leaves or stays silent.
func (l *lobby) serve(server *webtransport.Server, w http.ResponseWriter, r *http.Request) {
	from := network(r.RemoteAddr)
	if !l.admit(from) {
		slog.Warn("guest refused", "reason", "too many from one address")
		http.Error(w, "too many guests from this address", http.StatusTooManyRequests)
		return
	}
	defer l.release(from)
	home, g, slot, ok := l.join()
	if !ok {
		slog.Warn("guest refused", "reason", "all worlds are full")
		http.Error(w, "all worlds are full", http.StatusServiceUnavailable)
		return
	}
	defer home.leave(slot)
	session, err := server.Upgrade(w, r)
	if err != nil {
		slog.Warn("guest refused", "reason", err.Error())
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	defer session.CloseWithError(0, "")
	// The log has no addresses, so it has no personal data.
	came := time.Now()
	slog.Info("guest came", "slot", slot)
	defer func() { slog.Info("guest left", "slot", slot, "seconds", int(time.Since(came).Seconds())) }()
	go write(session, g, slot)
	for {
		ctx, cancel := context.WithTimeout(session.Context(), silence)
		packet, err := session.ReceiveDatagram(ctx)
		cancel()
		if err != nil {
			return
		}
		home.store(g, packet)
	}
}

// write sends snapshots to one guest, so that a slow connection delays nobody else.
func write(session *webtransport.Session, g *guest, slot int) {
	for {
		select {
		case <-session.Context().Done():
			return
		case news := <-g.news:
			// A lost datagram needs no repair, because the next snapshot replaces it.
			_ = session.SendDatagram(news.packet(slot))
		}
	}
}

// serveHash gives the hash of the certificate to pages from trusted origins; they need it to accept the certificate.
func serveHash(address string, certificate tls.Certificate, trusted func(*http.Request) bool) error {
	hash := sha256.Sum256(certificate.Certificate[0])
	server := &http.Server{
		Addr:              address,
		ReadHeaderTimeout: 5 * time.Second,
		Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodGet || r.URL.Path != "/hash" || !trusted(r) {
				http.NotFound(w, r)
				return
			}
			w.Header().Set("Access-Control-Allow-Origin", r.Header.Get("Origin"))
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Content-Type", "application/octet-stream")
			_, _ = w.Write(hash[:])
		}),
	}
	return server.ListenAndServe()
}

// isTrusted accepts the configured origin, and pages that the same computer serves.
func isTrusted(origin, configured string) bool {
	if origin == "" {
		return false
	}
	if origin == configured {
		return true
	}
	u, err := url.Parse(origin)
	return err == nil && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1")
}

// newCertificate makes a certificate with its key in memory only.
func newCertificate() (tls.Certificate, error) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return tls.Certificate{}, err
	}
	start := time.Now().Add(-time.Hour)
	template := &x509.Certificate{
		NotBefore:   start,
		NotAfter:    start.Add(certificateLife),
		KeyUsage:    x509.KeyUsageDigitalSignature,
		ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		DNSNames:    []string{"localhost"},
		IPAddresses: []net.IP{net.IPv4(127, 0, 0, 1)},
	}
	der, err := x509.CreateCertificate(rand.Reader, template, template, &key.PublicKey, key)
	if err != nil {
		return tls.Certificate{}, err
	}
	return tls.Certificate{Certificate: [][]byte{der}, PrivateKey: key}, nil
}
