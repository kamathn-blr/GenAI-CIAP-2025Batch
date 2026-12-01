import hmac
from functools import wraps
from flask import request, jsonify, g
from config import Config


def get_valid_api_keys():
    """
    Parses API_KEYS from config.
    Format: "client1:key1,client2:key2"
    Returns: dict { key_string -> client_name }
    """
    keys_dict = {}
    raw = Config.API_KEYS_RAW.strip() if Config.API_KEYS_RAW else ''
    if not raw:
        return keys_dict
    for item in raw.split(','):
        item = item.strip()
        if not item:
            continue
        if ':' in item:
            client, key = item.split(':', 1)
            keys_dict[key.strip()] = client.strip()
        else:
            keys_dict[item] = 'default_client'
    return keys_dict


def require_api_key(f):
    """
    Decorator protecting /api/v1/* endpoints.
    Returns:
      401 AUTH_KEY_MISSING  — no X-API-Key header at all
      403 AUTH_KEY_INVALID  — header present but key not recognised
    Uses hmac.compare_digest to avoid timing attacks.
    """
    @wraps(f)
    def decorated_function(*args, **kwargs):
        api_key = request.headers.get('X-API-Key')

        # 1. Header missing → 401
        if not api_key:
            return jsonify({
                "success": False,
                "error": {
                    "code": "AUTH_KEY_MISSING",
                    "message": "Missing required 'X-API-Key' authentication header."
                }
            }), 401

        # 2. Header present but wrong → 403
        valid_keys = get_valid_api_keys()
        matched_client = None
        for valid_key, client_name in valid_keys.items():
            # constant-time compare prevents timing attacks
            if hmac.compare_digest(api_key, valid_key):
                matched_client = client_name
                break

        if not matched_client:
            return jsonify({
                "success": False,
                "error": {
                    "code": "AUTH_KEY_INVALID",
                    "message": "Invalid API key provided."
                }
            }), 403  # 403: authenticated attempt, but key is wrong

        # 3. Valid key → attach client identity and continue
        g.client_name = matched_client
        return f(*args, **kwargs)

    return decorated_function
