# Relay as a small container without a shell and without root rights. Any host that passes UDP to a container can run it.
FROM golang:1.26-alpine AS build
WORKDIR /relay
COPY go.mod go.sum ./
RUN go mod download
COPY *.go ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /relay/relay .

FROM gcr.io/distroless/static-debian13:nonroot
COPY --from=build /relay/relay /relay
EXPOSE 4433/udp
ENTRYPOINT ["/relay", "-addr", ":4433"]
