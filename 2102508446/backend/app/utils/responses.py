from flask import jsonify

def success_response(data=None, message="Operation successful", status_code=200):
    response = {
        "success": True,
        "message": message
    }
    if data is not None:
        response["data"] = data
    return jsonify(response), status_code

def error_response(error="An error occurred", details=None, status_code=400):
    response = {
        "success": False,
        "error": error
    }
    if details:
        response["details"] = details
    return jsonify(response), status_code
