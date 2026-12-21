# CasaPanel Homelab — imagen ligera, sin dependencias que instalar.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    CASAPANEL_HOST=0.0.0.0 \
    CASAPANEL_PORT=8080 \
    CASAPANEL_DB=/data/casapanel.db

WORKDIR /app

# Usuario sin privilegios: el panel nunca corre como root.
RUN addgroup --system casapanel && adduser --system --ingroup casapanel casapanel \
    && mkdir -p /data && chown casapanel:casapanel /data

COPY app ./app
COPY run.py ./run.py
COPY scripts/generar_iconos.py ./scripts/generar_iconos.py
# Iconos PNG de la PWA: se generan, no se guardan en el repo.
RUN python scripts/generar_iconos.py

USER casapanel
EXPOSE 8080
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/api/health', timeout=4)" || exit 1

CMD ["python", "run.py"]
