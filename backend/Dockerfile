# AquaSense AI — FastAPI + PyTorch Inference Server
# Configured for Hugging Face Spaces (Docker SDK, port 7860) and any container host.
FROM python:3.11-slim

# Create non-root user (recommended by Hugging Face Spaces)
RUN useradd -m -u 1000 user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=7860

WORKDIR /app

# Install CPU-only PyTorch first to keep the image small and avoid CUDA downloads
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip \
 && pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir -r requirements.txt

# Copy backend code and trained model artifacts
COPY --chown=user:user main.py .
COPY --chown=user:user models/ ./models/

USER user

EXPOSE 7860

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-7860}"]
