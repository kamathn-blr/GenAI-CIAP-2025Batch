import time
import uuid
import logging
from collections import defaultdict
from flask import Flask, request, jsonify, g, make_response
from flask_cors import CORS
from config import Config
from validators import validate_analyze_request
from gemini_service import analyze_code_with_gemini, AIAnalysisError
from auth import require_api_key
from webhooks import (
    register_webhook,
    list_webhooks,
    delete_webhook,
    dispatch_webhook_event
)

# Minimal logging configuration: NEVER log request bodies, API keys, or code
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

# -----------------------------------------------------------------------------
# In-Memory Rate Limiter (Per Instance)
# Note: In a serverless environment like Vercel, separate instances do not
# share memory. This limiter guards against rapid bursts hitting a single instance.
# -----------------------------------------------------------------------------
_request_records = defaultdict(list)

def check_rate_limit(client_id: str) -> tuple[bool, int]:
    """
    Checks if client_id exceeded rate limit.
    Returns (is_allowed: bool, retry_after_seconds: int).
    """
    now = time.time()
    window = Config.RATE_LIMIT_WINDOW
    max_reqs = Config.RATE_LIMIT_REQUESTS

    timestamps = _request_records[client_id]
    # Prune timestamps outside current sliding window
    _request_records[client_id] = [t for t in timestamps if now - t < window]

    if len(_request_records[client_id]) >= max_reqs:
        oldest = _request_records[client_id][0]
        retry_after = max(1, int(window - (now - oldest)))
        return False, retry_after

    _request_records[client_id].append(now)
    return True, 0

def reset_rate_limits():
    """Helper to reset in-memory rate limits (useful for testing)."""
    _request_records.clear()


def handle_code_analysis(data, endpoint_label="website"):
    """
    Common handler for code analysis requests.
    Used by /api/analyze and versioned /api/v1/analyze.
    """
    if data is None:
        return jsonify({
            "success": False,
            "error": {
                "code": "INVALID_JSON",
                "message": "Request body must be a valid JSON object."
            }
        }), 400

    # 1. Validation
    is_valid, error_resp, status_code = validate_analyze_request(data)
    if not is_valid:
        return jsonify(error_resp), status_code

    language = data['language'].strip().lower()
    code = data['code']
    analysis_id = str(uuid.uuid4())[:8]

    # 2. AI Analysis (Gemini Primary with GroqCloud Fallback)
    try:
        result = analyze_code_with_gemini(language, code)

        provider = result.get("provider", "gemini")
        fallback_used = result.get("fallback_used", False)
        fallback_reason = result.get("fallback_reason")

        # 3. Webhook notification on successful v1-api analysis
        if endpoint_label == "v1-api":
            client_name = getattr(g, 'client_name', None)
            try:
                tc_not = result.get("time_complexity", {}).get("notation", "N/A")
                opt_tc_not = result.get("optimized_time_complexity", {}).get("notation", "N/A")
                webhook_data = {
                    "analysis_id": analysis_id,
                    "language": language,
                    "time_complexity": tc_not,
                    "optimized_time_complexity": opt_tc_not,
                    "provider": provider,
                    "fallback_used": fallback_used
                }
                dispatch_webhook_event("analysis.completed", webhook_data, client_name=client_name)
            except Exception as wh_err:
                logger.warning(f"Webhook dispatch non-fatal error: {wh_err}")

        resp_payload = {
            "success": True,
            "analysis_id": analysis_id,
            "language": language,
            "provider": provider,
            "fallback_used": fallback_used,
            "result": result,
            "disclaimer": result.get("disclaimer", "")
        }
        if fallback_used and fallback_reason:
            resp_payload["fallback_reason"] = fallback_reason

        return jsonify(resp_payload), 200

    except AIAnalysisError as aie:
        return jsonify({
            "success": False,
            "error": {
                "code": aie.code,
                "message": aie.message
            }
        }), aie.status_code

    except ValueError as ve:
        err_msg = str(ve)
        if "Gemini API key is not configured" in err_msg:
            return jsonify({
                "success": False,
                "error": {
                    "code": "CONFIG_ERROR",
                    "message": "Gemini API key is not configured on the backend server."
                }
            }), 500
        return jsonify({
            "success": False,
            "error": {
                "code": "BAD_REQUEST",
                "message": err_msg
            }
        }), 400

    except Exception:
        # Generic error handler - never leak secrets or stack traces
        return jsonify({
            "success": False,
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected server error occurred while analyzing the code."
            }
        }), 500


def create_app():
    """Application factory for the Code Optimiser Flask backend."""
    app = Flask(__name__)
    app.config.from_object(Config)

    # CORS setup
    allowed_origins = Config.get_allowed_origins()
    use_credentials = (allowed_origins != '*')
    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": allowed_origins,
                "methods": ["GET", "POST", "DELETE", "OPTIONS"],
                "allow_headers": ["Content-Type", "X-API-Key", "Authorization"]
            }
        },
        supports_credentials=use_credentials
    )

    # -------------------------------------------------------------------------
    # Request Timing, Logging & Rate Limiting Middleware
    # -------------------------------------------------------------------------
    @app.before_request
    def before_request_handler():
        g.start_time = time.time()

        # Handle rate limiting on /api/ endpoints (skip health & docs to keep monitoring safe)
        if request.path.startswith('/api/') and request.path not in ('/api/health', '/api/docs'):
            client_ip = request.headers.get('X-Forwarded-For', request.remote_addr or '127.0.0.1').split(',')[0].strip()
            # If authenticated with API key, qualify by client_ip
            client_id = f"ip:{client_ip}"
            allowed, retry_after = check_rate_limit(client_id)
            if not allowed:
                resp = jsonify({
                    "success": False,
                    "error": {
                        "code": "RATE_LIMITED",
                        "message": f"Rate limit of {Config.RATE_LIMIT_REQUESTS} requests per minute exceeded. Please try again in {retry_after} seconds."
                    }
                })
                resp.status_code = 429
                resp.headers['Retry-After'] = str(retry_after)
                return resp

    @app.after_request
    def after_request_handler(response):
        # 1. Security Headers
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['Cache-Control'] = 'no-store'

        # 2. Structured Operational Logging (No secrets, no payloads)
        duration_ms = 0.0
        if hasattr(g, 'start_time'):
            duration_ms = round((time.time() - g.start_time) * 1000, 2)
        logger.info(f"{request.method} {request.path} {response.status_code} ({duration_ms}ms)")

        return response

    # -------------------------------------------------------------------------
    # Root & Documentation Endpoints
    # -------------------------------------------------------------------------
    @app.route('/', methods=['GET'])
    def root_endpoint():
        """Returns service status and API docs link."""
        return jsonify({
            "service": "code-optimiser-backend",
            "version": "1.0.0",
            "status": "ok",
            "docs": "/api/docs"
        }), 200

    @app.route('/api/docs', methods=['GET'])
    def api_docs_endpoint():
        """Returns structured JSON catalogue of all available API endpoints."""
        endpoints = [
            {
                "method": "GET",
                "path": "/",
                "auth_required": False,
                "purpose": "Service root metadata and docs link"
            },
            {
                "method": "GET",
                "path": "/api/health",
                "auth_required": False,
                "purpose": "Health check probe to verify backend availability"
            },
            {
                "method": "GET",
                "path": "/api/docs",
                "auth_required": False,
                "purpose": "Catalogue of all available endpoints and instructions"
            },
            {
                "method": "POST",
                "path": "/api/analyze",
                "auth_required": False,
                "purpose": "Analyze and optimize code for the web frontend interface"
            },
            {
                "method": "POST",
                "path": "/api/v1/analyze",
                "auth_required": True,
                "header": "X-API-Key: <key>",
                "purpose": "Versioned external API code analysis with automatic webhook triggers"
            },
            {
                "method": "POST",
                "path": "/api/v1/webhooks",
                "auth_required": True,
                "header": "X-API-Key: <key>",
                "purpose": "Register an HTTPS webhook URL to receive analysis.completed notifications"
            },
            {
                "method": "GET",
                "path": "/api/v1/webhooks",
                "auth_required": True,
                "header": "X-API-Key: <key>",
                "purpose": "List all webhooks registered under the caller's API key"
            },
            {
                "method": "DELETE",
                "path": "/api/v1/webhooks/<webhook_id>",
                "auth_required": True,
                "header": "X-API-Key: <key>",
                "purpose": "Remove a registered webhook by ID"
            },
            {
                "method": "POST",
                "path": "/api/v1/webhooks/test",
                "auth_required": True,
                "header": "X-API-Key: <key>",
                "purpose": "Send a sample webhook.test ping event and return delivery result"
            }
        ]
        return jsonify({
            "service": "code-optimiser-backend",
            "version": "1.0.0",
            "endpoints": endpoints
        }), 200

    # -------------------------------------------------------------------------
    # Health Endpoint
    # -------------------------------------------------------------------------
    @app.route('/api/health', methods=['GET'])
    def health_check():
        return jsonify({
            "status": "ok",
            "service": "code-optimiser-backend",
            "version": "1.0.0",
            "ai_providers": {
                "gemini": Config.has_gemini(),
                "groq": Config.has_groq()
            }
        }), 200

    # -------------------------------------------------------------------------
    # Code Analysis Endpoints
    # -------------------------------------------------------------------------
    @app.route('/api/analyze', methods=['POST'])
    def analyze_code_website():
        data = request.get_json(silent=True)
        return handle_code_analysis(data, endpoint_label="website")

    @app.route('/api/v1/analyze', methods=['POST'])
    @require_api_key
    def analyze_code_v1():
        data = request.get_json(silent=True)
        return handle_code_analysis(data, endpoint_label="v1-api")

    # -------------------------------------------------------------------------
    # Webhook Management Endpoints
    # -------------------------------------------------------------------------
    @app.route('/api/v1/webhooks', methods=['POST'])
    @require_api_key
    def register_webhook_endpoint():
        data = request.get_json(silent=True)
        if not data or not isinstance(data, dict):
            return jsonify({
                "success": False,
                "error": {
                    "code": "INVALID_JSON",
                    "message": "Request body must be a valid JSON object."
                }
            }), 400

        url = data.get('url')
        if not url:
            return jsonify({
                "success": False,
                "error": {
                    "code": "MISSING_URL",
                    "message": "Field 'url' is required."
                }
            }), 400

        events = data.get('events', ['analysis.completed'])
        webhook_record, err_msg = register_webhook(g.client_name, url, events)

        if err_msg:
            return jsonify({
                "success": False,
                "error": {
                    "code": "INVALID_WEBHOOK_URL",
                    "message": err_msg
                }
            }), 400

        return jsonify({
            "success": True,
            "message": "Webhook registered successfully.",
            "webhook": webhook_record
        }), 201

    @app.route('/api/v1/webhooks', methods=['GET'])
    @require_api_key
    def list_webhooks_endpoint():
        client_hooks = list_webhooks(g.client_name)
        return jsonify({
            "success": True,
            "count": len(client_hooks),
            "webhooks": client_hooks
        }), 200

    @app.route('/api/v1/webhooks/<webhook_id>', methods=['DELETE'])
    @require_api_key
    def delete_webhook_endpoint(webhook_id):
        deleted, found = delete_webhook(g.client_name, webhook_id)
        if not found or not deleted:
            return jsonify({
                "success": False,
                "error": {
                    "code": "WEBHOOK_NOT_FOUND",
                    "message": f"Webhook '{webhook_id}' not found or does not belong to you."
                }
            }), 404

        return jsonify({
            "success": True,
            "message": f"Webhook '{webhook_id}' has been removed successfully."
        }), 200

    @app.route('/api/v1/webhooks/test', methods=['POST'])
    @require_api_key
    def test_webhook_endpoint():
        """Sends a sample webhook.test ping event and returns delivery result."""
        data = request.get_json(silent=True) or {}
        target_wh_id = data.get('webhook_id')

        test_data = {
            "message": "This is a test webhook event from Code Optimiser Assistant.",
            "client": g.client_name,
            "timestamp": time.time()
        }
        deliveries = dispatch_webhook_event("webhook.test", test_data, client_name=g.client_name)

        if target_wh_id:
            deliveries = [d for d in deliveries if d.get('webhook_id') == target_wh_id]

        overall_success = any(d.get('success', False) for d in deliveries) if deliveries else False
        return jsonify({
            "success": overall_success,
            "message": f"Test event dispatched to {len(deliveries)} webhook target(s).",
            "deliveries": deliveries
        }), 200

    # -------------------------------------------------------------------------
    # Consistent Error Handlers
    # -------------------------------------------------------------------------
    @app.errorhandler(400)
    def bad_request(e):
        msg = getattr(e, 'description', str(e))
        return jsonify({
            "success": False,
            "error": {"code": "BAD_REQUEST", "message": str(msg)}
        }), 400

    @app.errorhandler(404)
    def not_found(e):
        return jsonify({
            "success": False,
            "error": {"code": "NOT_FOUND", "message": "The requested endpoint does not exist."}
        }), 404

    @app.errorhandler(405)
    def method_not_allowed(e):
        return jsonify({
            "success": False,
            "error": {"code": "METHOD_NOT_ALLOWED", "message": "HTTP method not allowed on this endpoint."}
        }), 405

    @app.errorhandler(413)
    def request_entity_too_large(e):
        return jsonify({
            "success": False,
            "error": {
                "code": "CODE_TOO_LONG",
                "message": f"Payload exceeds maximum allowed limit of {Config.MAX_CODE_CHARS} characters."
            }
        }), 413

    @app.errorhandler(429)
    def rate_limit_error(e):
        return jsonify({
            "success": False,
            "error": {
                "code": "RATE_LIMITED",
                "message": "Too many requests. Please slow down."
            }
        }), 429

    @app.errorhandler(500)
    def internal_server_error(e):
        return jsonify({
            "success": False,
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected server error occurred."
            }
        }), 500

    return app

app = create_app()

if __name__ == '__main__':
    print(f"Starting Flask backend on port {Config.PORT} (Debug: {Config.DEBUG})...")
    app.run(host='0.0.0.0', port=Config.PORT, debug=Config.DEBUG)
