from flask import Flask, render_template, request, redirect, url_for, jsonify
import pandas as pd
import joblib
import os
import traceback
from datetime import datetime

app = Flask(__name__)

UPLOAD_FOLDER = "uploads"
ALLOWED_EXTENSIONS = {"csv"}
app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER

# Ensure uploads folder exists
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# Load model
try:
    model = joblib.load("air_compressor_rf_model.pkl")
except Exception as e:
    print(f"[ERROR] Failed to load model: {e}")
    model = None

REQUIRED_COLUMNS = ["temperature", "vibration", "pressure"]

# In-memory event log
event_log = []


def log_event(level, source, message):
    event_log.append({
        "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "level": level,
        "source": source,
        "message": message,
    })


def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


# ---------- PAGES ----------

@app.route("/")
def home():
    return render_template("index.html")


@app.route("/dashboard")
def dashboard():
    return render_template("dashboard.html")


# ---------- API ----------

@app.route("/upload", methods=["POST"])
def upload():
    if "file" not in request.files:
        log_event("WARNING", "UPLOAD", "No file part in request.")
        return redirect(url_for("home"))

    file = request.files["file"]

    if file.filename == "":
        log_event("WARNING", "UPLOAD", "Empty filename submitted.")
        return redirect(url_for("home"))

    if not allowed_file(file.filename):
        log_event("WARNING", "UPLOAD", f"Invalid file type: {file.filename}")
        return redirect(url_for("home"))

    if model is None:
        log_event("CRITICAL", "MODEL", "ML model is not loaded. Cannot predict.")
        return redirect(url_for("home"))

    try:
        path = os.path.join(app.config["UPLOAD_FOLDER"], file.filename)
        file.save(path)
        log_event("INFO", "UPLOAD", f"File saved: {file.filename}")

        df = pd.read_csv(path)

        # Validate columns
        missing = [c for c in REQUIRED_COLUMNS if c not in df.columns]
        if missing:
            log_event("CRITICAL", "UPLOAD", f"Missing columns: {missing}")
            return redirect(url_for("home"))

        X = df[REQUIRED_COLUMNS]

        predictions = model.predict(X)
        df["failure_prediction"] = predictions

        output_path = os.path.join(UPLOAD_FOLDER, "processed_data.csv")
        df.to_csv(output_path, index=False)

        log_event("INFO", "MODEL", f"Predictions generated for {len(df)} records.")

        return redirect("/dashboard")

    except Exception as e:
        log_event("CRITICAL", "SYSTEM", f"Upload processing error: {str(e)}")
        traceback.print_exc()
        return redirect(url_for("home"))


@app.route("/api/data")
def api_data():
    processed_path = os.path.join(UPLOAD_FOLDER, "processed_data.csv")

    if not os.path.exists(processed_path):
        return jsonify({"error": "No processed data available. Upload a CSV first."}), 404

    try:
        df = pd.read_csv(processed_path)

        return jsonify({
            "sensors": {
                "temperature": df["temperature"].tolist(),
                "pressure": df["pressure"].tolist(),
                "vibration": df["vibration"].tolist(),
            },
            "prediction": {
                "failure_probability": round(float(df["failure_prediction"].mean()), 4),
            },
            "stats": {
                "avg_temperature": round(float(df["temperature"].mean()), 1),
                "avg_pressure": round(float(df["pressure"].mean()), 1),
                "avg_vibration": round(float(df["vibration"].mean()), 2),
                "max_temperature": round(float(df["temperature"].max()), 1),
                "max_pressure": round(float(df["pressure"].max()), 1),
                "max_vibration": round(float(df["vibration"].max()), 2),
                "min_temperature": round(float(df["temperature"].min()), 1),
                "min_pressure": round(float(df["pressure"].min()), 1),
                "min_vibration": round(float(df["vibration"].min()), 2),
                "record_count": len(df),
                "failure_count": int(df["failure_prediction"].sum()),
                "healthy_count": int(len(df) - df["failure_prediction"].sum()),
            },
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/logs")
def api_logs():
    return jsonify(event_log)


if __name__ == "__main__":
    import os

    log_event("INFO", "KERNEL", "System startup sequence initiated.")

    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port)
