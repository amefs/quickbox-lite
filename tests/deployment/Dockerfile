FROM node:24-slim AS base
ENV DEBIAN_FRONTEND=noninteractive
ENV npm_config_cache=/opt/quickbox-npm-cache npm_config_audit=false npm_config_fund=false
RUN apt-get update && apt-get install -y --no-install-recommends \
    nginx sudo openssl rsync curl python3 procps util-linux iproute2 ca-certificates git \
    && rm -rf /var/lib/apt/lists/* \
    && ln -sf /usr/local/bin/node /usr/bin/node
WORKDIR /opt/quickbox-source
COPY --from=baseline / /opt/quickbox-baseline/
RUN cd /opt/quickbox-baseline/setup/dashboard/ws && npm ci --omit=dev
COPY tests/deployment/package*.json tests/deployment/
RUN cd tests/deployment && npm ci
COPY setup/dashboard/ws/package*.json setup/dashboard/ws/
RUN cd setup/dashboard/ws && npm ci --omit=dev

FROM base AS runtime
COPY . .
ENV QUICKBOX_TEST_DISPOSABLE=1
ENV npm_config_offline=true
CMD ["python3", "tests/deployment/run.py"]
