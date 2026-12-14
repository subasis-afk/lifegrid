FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    LIFEGRID_HOST=0.0.0.0 \
    LIFEGRID_PORT=5000 \
    LIFEGRID_INSTANCE_DIR=/var/lib/lifegrid \
    LIFEGRID_AI_PROVIDER=rules

WORKDIR /app

RUN addgroup --system --gid 10001 lifegrid \
    && adduser --system --uid 10001 --ingroup lifegrid --home /app lifegrid \
    && mkdir -p /var/lib/lifegrid \
    && chown -R lifegrid:lifegrid /app /var/lib/lifegrid

COPY --chown=lifegrid:lifegrid requirements.txt ./
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

COPY --chown=lifegrid:lifegrid . .

USER 10001:10001
EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5000/api/health', timeout=3).read()" || exit 1

CMD ["python", "serve.py"]
