# CasaPanel Homelab — imagen pequeña: binario Rust + interfaz web.
# Etapa 1: compilar el binario nativo.
FROM rust:1-slim AS compilador
WORKDIR /build
# Herramientas para compilar SQLite incluido (bundled).
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential pkg-config && rm -rf /var/lib/apt/lists/*
COPY Cargo.toml Cargo.lock ./
COPY src ./src
RUN cargo build --release && strip target/release/casapanel

# Etapa 2: solo el binario y los estáticos. Arranca al instante y gasta
# muy poca memoria en tu Proxmox.
FROM debian:bookworm-slim
RUN groupadd --system casapanel && useradd --system --gid casapanel casapanel \
    && mkdir -p /data/actualizaciones && chown -R casapanel:casapanel /data
WORKDIR /app
COPY --from=compilador /build/target/release/casapanel /app/casapanel
COPY static ./static
ENV CASAPANEL_HOST=0.0.0.0 \
    CASAPANEL_PORT=8080 \
    CASAPANEL_DB=/data/casapanel.db \
    CASAPANEL_STATIC=/app/static \
    CASAPANEL_ACTUALIZACIONES=/data/actualizaciones \
    TZ=Europe/Madrid
USER casapanel
EXPOSE 8080
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD /app/casapanel --salud || exit 1
CMD ["/app/casapanel"]
