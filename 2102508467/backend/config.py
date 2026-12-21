import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env if it exists (local dev).
# On Vercel, env vars come from the dashboard — no .env file, no crash.
BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / '.env'
if ENV_PATH.exists():
    load_dotenv(dotenv_path=ENV_PATH)
else:
    load_dotenv()   # picks up system env vars if set


class Config:
    """
    Central config loaded from environment variables.
    Every setting has a safe default so the app starts even without a .env file.
    """

    # --- Gemini AI ---
    GEMINI_API_KEY = os.getenv('GEMINI_API_KEY', '')
    GEMINI_MODEL   = os.getenv('GEMINI_MODEL',   'gemini-3.5-flash-lite')
    GEMINI_TIMEOUT = int(os.getenv('GEMINI_TIMEOUT', 25))

    # --- GroqCloud AI (Fallback Provider) ---
    GROQ_API_KEY        = os.getenv('GROQ_API_KEY', '')
    GROQ_MODEL          = os.getenv('GROQ_MODEL', 'qwen/qwen3.8-27b')
    GROQ_BASE_URL       = os.getenv('GROQ_BASE_URL', 'https://api.groq.com/openai/v1')
    GROQ_TIMEOUT        = int(os.getenv('GROQ_TIMEOUT', 20))
    AI_FALLBACK_ENABLED = os.getenv('AI_FALLBACK_ENABLED', 'True').lower() in ('true', '1', 't')

    # --- CORS ---
    # "*" means allow all origins; comma-separated for specific list
    ALLOWED_ORIGIN = os.getenv('ALLOWED_ORIGIN', 'http://localhost:5173,http://localhost:5174')

    # --- Auth ---
    API_KEYS_RAW = os.getenv('API_KEYS', 'client_demo:key_demo_secret123')

    # --- Validation ---
    MAX_CODE_CHARS = int(os.getenv('MAX_CODE_CHARS', 8000))
    SUPPORTED_LANGUAGES = ['python', 'javascript', 'java', 'cpp', 'c']

    # --- Server ---
    PORT  = int(os.getenv('PORT', 5001))
    DEBUG = os.getenv('FLASK_DEBUG', 'False').lower() in ('true', '1', 't')

    # --- Rate limiting (in-memory, per IP, simple sliding window) ---
    # NOTE: serverless instances don't share memory, so this limit is per-instance.
    RATE_LIMIT_REQUESTS = int(os.getenv('RATE_LIMIT_REQUESTS', 30))
    RATE_LIMIT_WINDOW   = int(os.getenv('RATE_LIMIT_WINDOW',   60))   # seconds

    @classmethod
    def has_gemini(cls) -> bool:
        """Returns True if a non-placeholder Gemini API key is configured."""
        val = cls.GEMINI_API_KEY.strip() if cls.GEMINI_API_KEY else ''
        return bool(val and val != 'your_gemini_api_key_here')

    @classmethod
    def has_groq(cls) -> bool:
        """Returns True if a non-placeholder Groq API key is configured."""
        val = cls.GROQ_API_KEY.strip() if cls.GROQ_API_KEY else ''
        return bool(val and val != 'your_groq_api_key_here')

    @classmethod
    def get_allowed_origins(cls):
        """
        Returns CORS allowed origins.
        If ALLOWED_ORIGIN is exactly '*', returns the string '*' (allow all — credentials disabled).
        Otherwise parses comma-separated list and always adds localhost dev ports.
        """
        raw = os.getenv('ALLOWED_ORIGIN', '')
        # Guard against accidental double-prefix in .env
        if 'ALLOWED_ORIGIN=' in raw:
            raw = raw.replace('ALLOWED_ORIGIN=', '')
        raw = raw.strip()

        if raw == '*':
            return '*'   # wildcard — CORS lib handles this; credentials must be disabled

        origins = set()
        for item in raw.split(','):
            item = item.strip()
            if item:
                origins.add(item)

        # Always allow standard Vite dev ports locally
        for port in ('5173', '5174', '5175'):
            origins.add(f"http://localhost:{port}")
            origins.add(f"http://127.0.0.1:{port}")

        return list(origins)
