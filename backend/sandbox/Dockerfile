FROM python:3.12-slim
RUN pip install --no-cache-dir pytest==9.2.0
RUN useradd --create-home sandbox
USER sandbox
WORKDIR /work