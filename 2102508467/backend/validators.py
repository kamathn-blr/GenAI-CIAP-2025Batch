from config import Config

def validate_analyze_request(data):
    """
    Validates payload for code analysis requests.
    Returns:
        (is_valid: bool, error_dict: dict | None, status_code: int)
    """
    if not isinstance(data, dict):
        return False, {
            "success": False,
            "error": {
                "code": "INVALID_JSON",
                "message": "Request body must be a valid JSON object."
            }
        }, 400

    # 1. Validate 'code' field
    if 'code' not in data:
        return False, {
            "success": False,
            "error": {
                "code": "MISSING_FIELD",
                "message": "Field 'code' is required."
            }
        }, 400

    code = data.get('code')
    if not isinstance(code, str):
        return False, {
            "success": False,
            "error": {
                "code": "INVALID_TYPE",
                "message": "Field 'code' must be a string."
            }
        }, 400

    stripped_code = code.strip()
    if not stripped_code:
        return False, {
            "success": False,
            "error": {
                "code": "EMPTY_CODE",
                "message": "The 'code' field cannot be empty or only whitespace."
            }
        }, 400

    if len(code) > Config.MAX_CODE_CHARS:
        return False, {
            "success": False,
            "error": {
                "code": "CODE_TOO_LONG",
                "message": f"Code length ({len(code)} characters) exceeds the maximum limit of {Config.MAX_CODE_CHARS} characters."
            }
        }, 413

    # 2. Validate 'language' field
    if 'language' not in data:
        return False, {
            "success": False,
            "error": {
                "code": "MISSING_FIELD",
                "message": "Field 'language' is required."
            }
        }, 400

    language = data.get('language')
    if not isinstance(language, str):
        return False, {
            "success": False,
            "error": {
                "code": "INVALID_TYPE",
                "message": "Field 'language' must be a string."
            }
        }, 400

    supported = Config.SUPPORTED_LANGUAGES
    normalized_lang = language.strip().lower()
    if normalized_lang not in supported:
        return False, {
            "success": False,
            "error": {
                "code": "UNSUPPORTED_LANGUAGE",
                "message": f"Language '{language}' is not supported. Supported languages are: {', '.join(supported)}."
            }
        }, 400

    return True, None, 200
