# CampusFix REST API & Webhooks Documentation
## College Maintenance Complaint and Tracking System

This documentation provides complete specifications for external systems (e.g. college ERPs, student mobile applications, IoT facility sensor nodes) integrating with the **CampusFix** platform.

---

## 1. Authentication

All requests to the external REST API require an API key passed in the `Authorization` header as a Bearer token, or in the `X-API-Key` header.

### Authentication Headers:
```http
Authorization: Bearer cmp_live_college_test_key_987654321
```
*or*
```http
X-API-Key: cmp_live_college_test_key_987654321
```

> **Pre-configured Test Key:** `cmp_live_college_test_key_987654321`  
> In production, API keys are hashed with **SHA-256** before database storage. Raw keys are never stored in plaintext.

---

## 2. Standard HTTP Status Codes & Error Responses

| Status Code | Meaning | Description |
| :--- | :--- | :--- |
| `200 OK` | Success | The request succeeded. |
| `201 Created` | Resource Created | Complaint or webhook subscription created. |
| `400 Bad Request` | Validation Error | Missing required fields or invalid values. |
| `401 Unauthorized` | Auth Failed | Missing, invalid, or revoked API key. |
| `404 Not Found` | Not Found | Complaint with the requested ID was not found. |
| `500 Server Error` | Error | Internal processing error. |

### Standard Error JSON Format:
```json
{
  "error": {
    "code": 400,
    "message": "Field 'title' is required and must have at least 5 characters.",
    "timestamp": "2026-03-02T10:15:00.000Z"
  }
}
```

---

## 3. Endpoints Reference

### 3.1 Create Complaint
`POST /api/complaints`

Submits a new maintenance issue to the central college system and automatically triggers a `complaint.submitted` webhook to subscribers.

#### Request Example:
```bash
curl -X POST http://localhost:3000/api/complaints \
  -H "Authorization: Bearer cmp_live_college_test_key_987654321" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Corridor water pipe rupture outside Lab 4",
    "description": "High pressure water pipe is leaking onto corridor floor creating slip hazards.",
    "category": "plumbing",
    "priority": "high",
    "building": "Dr. APJ Abdul Kalam Block",
    "block": "Block B",
    "floor": "2nd Floor",
    "roomNumber": "Washroom Near Lab 4",
    "studentName": "Aarav Sharma",
    "studentEmail": "aarav.sharma@college.edu",
    "department": "Computer Science & Engineering"
  }'
```

#### Response Example (`201 Created`):
```json
{
  "message": "Complaint registered successfully.",
  "data": {
    "id": "cmp-1741000000000",
    "ticketNumber": "CMP-2026-108",
    "title": "Corridor water pipe rupture outside Lab 4",
    "description": "High pressure water pipe is leaking onto corridor floor creating slip hazards.",
    "category": "plumbing",
    "priority": "high",
    "status": "pending",
    "building": "Dr. APJ Abdul Kalam Block",
    "block": "Block B",
    "floor": "2nd Floor",
    "roomNumber": "Washroom Near Lab 4",
    "studentName": "Aarav Sharma",
    "studentEmail": "aarav.sharma@college.edu",
    "department": "Computer Science & Engineering",
    "updates": [
      {
        "id": "upd-1741000000001",
        "newStatus": "pending",
        "remarks": "Complaint submitted via External Developer REST API.",
        "createdAt": "2026-03-02T10:15:00.000Z"
      }
    ],
    "createdAt": "2026-03-02T10:15:00.000Z",
    "updatedAt": "2026-03-02T10:15:00.000Z"
  }
}
```

---

### 3.2 List Complaints (With Filters & Pagination)
`GET /api/complaints`

Query parameters:
* `status` (e.g. `pending`, `assigned`, `in_progress`, `resolved`, `closed`)
* `category` (e.g. `electrical`, `plumbing`, `furniture`, `cleaning`, `internet`, `classroom_equipment`)
* `priority` (e.g. `low`, `medium`, `high`, `critical`)
* `building` (e.g. `Abdul Kalam`)
* `search` (text search in ticket number, title, description, room)
* `page` (default: `1`)
* `limit` (default: `10`)

#### Request Example:
```bash
curl -X GET "http://localhost:3000/api/complaints?status=in_progress&priority=critical" \
  -H "Authorization: Bearer cmp_live_college_test_key_987654321"
```

#### Response Example (`200 OK`):
```json
{
  "data": [
    {
      "id": "cmp-002",
      "ticketNumber": "CMP-2026-102",
      "title": "Sparks emitting from distribution switchboard",
      "category": "electrical",
      "priority": "critical",
      "status": "in_progress",
      "building": "Sir CV Raman Tech Center",
      "roomNumber": "Room 304 (Lab 3)",
      "assignedTo": {
        "name": "Ramesh Kumar",
        "department": "Electrical Maintenance"
      }
    }
  ],
  "pagination": {
    "total": 1,
    "page": 1,
    "limit": 10,
    "totalPages": 1,
    "hasNextPage": false
  }
}
```

---

### 3.3 Get Single Complaint
`GET /api/complaints/[id]`

Retrieve complete complaint record and timeline by UUID or Ticket Number (e.g. `CMP-2026-101`).

#### Request Example:
```bash
curl -X GET http://localhost:3000/api/complaints/CMP-2026-101 \
  -H "Authorization: Bearer cmp_live_college_test_key_987654321"
```

---

### 3.4 Update Complaint Status
`PATCH /api/complaints/[id]/status`

Transitions status and appends a mandatory diagnostic audit remark. Triggers `complaint.status_updated` (and `complaint.resolved` when status is `resolved`).

#### Request Example:
```bash
curl -X PATCH http://localhost:3000/api/complaints/CMP-2026-101/status \
  -H "Authorization: Bearer cmp_live_college_test_key_987654321" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "resolved",
    "remarks": "Replaced ruptured PVC union joint with brass fitting. Pressurized pipe and verified leak-free."
  }'
```

---

### 3.5 Assign Maintenance Staff
`POST /api/complaints/[id]/assign`

Assigns a technician to a complaint. Sets status to `assigned` and triggers `complaint.assigned` webhook.

#### Request Example:
```bash
curl -X POST http://localhost:3000/api/complaints/CMP-2026-103/assign \
  -H "Authorization: Bearer cmp_live_college_test_key_987654321" \
  -H "Content-Type: application/json" \
  -d '{
    "staffId": "user-staff-1",
    "staffName": "Ramesh Kumar",
    "staffDepartment": "Electrical Maintenance",
    "notes": "Urgent work order dispatched by estate administrator."
  }'
```

---

### 3.6 Campus Facilities Analytics
`GET /api/analytics`

Returns campus-wide metrics, SLA resolution rates, category fault distributions, and building breakdowns.

#### Request Example:
```bash
curl -X GET http://localhost:3000/api/analytics \
  -H "Authorization: Bearer cmp_live_college_test_key_987654321"
```

#### Response Example (`200 OK`):
```json
{
  "timestamp": "2026-03-02T10:30:00.000Z",
  "metrics": {
    "totalComplaints": 7,
    "activeComplaints": 5,
    "resolvedComplaints": 2,
    "resolutionRatePercentage": 29,
    "averageResolutionHours": 3.4
  },
  "byStatus": {
    "pending": 2,
    "assigned": 1,
    "in_progress": 2,
    "resolved": 1,
    "closed": 1
  },
  "byPriority": {
    "critical": 2,
    "high": 2,
    "medium": 2,
    "low": 1
  }
}
```

---

### 3.7 AI Complaint Triage
`POST /api/ai/analyze`

External endpoint leveraging Google Gemini AI to auto-classify categories, assign priority, summarize text, and suggest solutions.

#### Request Example:
```bash
curl -X POST http://localhost:3000/api/ai/analyze \
  -H "Authorization: Bearer cmp_live_college_test_key_987654321" \
  -H "Content-Type: application/json" \
  -d '{
    "description": "Overhead projector in seminar hall 401 is flickering rapidly and shutting down mid-lecture.",
    "location": "Dr. APJ Abdul Kalam Block Room 401"
  }'
```

#### Response Example (`200 OK`):
```json
{
  "category": "Classroom Equipment",
  "priority": "High",
  "summary": "Classroom audiovisual equipment fault impairing lectures.",
  "suggested_action": "Inspect HDMI cabling, projector lamp ballast, and audio amplifier input.",
  "recommended_actions": [
    "Test display input using certified high-speed optical HDMI cable.",
    "Check projector lamp hours and clean thermal intake air filters.",
    "Verify clean AC UPS power supply to podium rack."
  ]
}
```

---

## 4. Webhook System Reference

The platform dispatches real-time JSON webhooks when lifecycle events occur:
* `complaint.submitted`
* `complaint.assigned`
* `complaint.status_updated`
* `complaint.resolved`

### 4.1 SSRF Security Protection
To prevent Server-Side Request Forgery, webhook URLs are strictly validated:
* Only `http:` and `https:` schemes are accepted.
* Internal cloud metadata endpoints (`169.254.169.254`, `metadata.google.internal`) are blocked.
* In production, private IPv4 subnets (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `127.0.0.1`) are denied.

### 4.2 HMAC SHA-256 Signature Verification
Every webhook delivery contains an HMAC SHA-256 signature in the `X-Webhook-Signature` header:

```http
X-Webhook-Event: complaint.status_updated
X-Webhook-Delivery: del_1741000000000_abc1
X-Webhook-Timestamp: 2026-03-02T10:45:00.000Z
X-Webhook-Signature: sha256=d3f7a1c8b2...
```

To verify the signature in Node.js:
```javascript
const crypto = require('crypto');

function verifyWebhook(rawPayloadString, signatureHeader, secret) {
  const expectedSignature = 'sha256=' + crypto
    .createHmac('sha256', secret)
    .update(rawPayloadString)
    .digest('hex');

  return crypto.timingSafeEqual(
    Buffer.from(signatureHeader),
    Buffer.from(expectedSignature)
  );
}
```

### 4.3 Webhook Payload Example:
```json
{
  "event": "complaint.status_updated",
  "complaintId": "CMP-2026-101",
  "timestamp": "2026-03-02T10:45:00.000Z",
  "data": {
    "id": "cmp-001",
    "ticketNumber": "CMP-2026-101",
    "title": "Water pipe rupture causing corridor flooding",
    "status": "resolved",
    "priority": "high",
    "category": "plumbing",
    "building": "Dr. APJ Abdul Kalam Block",
    "roomNumber": "Washroom Near Lab 4",
    "resolvedAt": "2026-03-02T10:45:00.000Z"
  }
}
```

### 4.4 Register a Webhook Subscription
`POST /api/webhooks/subscribe`

```bash
curl -X POST http://localhost:3000/api/webhooks/subscribe \
  -H "Authorization: Bearer cmp_live_college_test_key_987654321" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "http://localhost:3000/api/webhooks/test-receiver",
    "eventTypes": ["complaint.submitted", "complaint.status_updated", "complaint.resolved"]
  }'
```

