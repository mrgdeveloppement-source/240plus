FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY relay.py .
ENV ALLOWED_ORIGINS="*"
EXPOSE 8000
CMD ["uvicorn", "relay:app", "--host", "0.0.0.0", "--port", "8000"]
