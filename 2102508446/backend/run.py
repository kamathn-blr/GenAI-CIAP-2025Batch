import os
from app import create_app
from config import Config

app = create_app(Config)

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5001))
    debug = os.environ.get("FLASK_ENV", "development") == "development"
    print(f"Starting Smart Task and Assignment Deadline Manager API on port {port}...")
    app.run(host="0.0.0.0", port=port, debug=debug)
