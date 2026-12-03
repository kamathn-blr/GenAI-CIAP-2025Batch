import swaggerUi from 'swagger-ui-express';

export const swaggerSpec = {
  openapi: '3.0.0',
  info: {
    title: 'BrainSync Student Study & Resource Platform API',
    version: '1.0.0',
    description: `Official REST API documentation for BrainSync: University course study circles, peer-curated lecture notes library, real-time messaging, academic Q&A discussions, scheduled study sessions, Google Gemini AI tutoring, external developer API keys, and event webhooks with HMAC SHA-256 signatures.`,
  },
  servers: [
    { url: '/api', description: 'Student Application API' },
    { url: '/api/v1', description: 'Developer REST API v1' },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Student session JWT issued on registration or login.',
      },
      ApiKeyAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'X-API-Key',
        description: 'Student API Key generated via Developer Portal (format: bs_live_...).',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: { type: 'string', example: 'Descriptive error message.' },
        },
      },
      StudentProfile: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          email: { type: 'string', format: 'email' },
          full_name: { type: 'string', example: 'Vaishnavi Patil' },
          college: { type: 'string', example: 'University Student' },
          branch: { type: 'string', example: 'Computer Science & Engineering' },
          semester: { type: 'integer', example: 6 },
          bio: { type: 'string', example: 'Preparing for GATE and exploring distributed systems.' },
          avatar_url: { type: 'string', format: 'uri' },
          role: { type: 'string', enum: ['student'], example: 'student' },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      StudyGroup: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Distributed Computing Study Circle' },
          subject: { type: 'string', example: 'Distributed Systems' },
          description: { type: 'string' },
          is_private: { type: 'boolean', example: false },
          member_count: { type: 'integer', example: 5 },
          is_member: { type: 'boolean', example: true },
          is_creator: { type: 'boolean', example: false },
          invite_code: { type: 'string', example: 'K9X4M2' },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      Resource: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          title: { type: 'string', example: 'Raft Consensus Protocol Cheatsheet' },
          subject: { type: 'string', example: 'Distributed Systems' },
          semester: { type: 'integer', example: 6 },
          resource_type: { type: 'string', enum: ['notes', 'past_paper', 'cheatsheet', 'assignment'] },
          file_name: { type: 'string', example: 'raft_cheatsheet.pdf' },
          download_count: { type: 'integer', example: 12 },
          upvotes_count: { type: 'integer', example: 8 },
          has_voted: { type: 'boolean', example: false },
          uploader_name: { type: 'string', example: 'Student Member' },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        summary: 'Platform Health Check',
        tags: ['System'],
        responses: {
          200: { description: 'Platform is online and operational.' },
          503: { description: 'Platform or database is currently unavailable.' },
        },
      },
    },
    '/auth/register': {
      post: {
        summary: 'Student Registration',
        tags: ['Authentication'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password', 'full_name'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 6 },
                  full_name: { type: 'string' },
                  college: { type: 'string' },
                  branch: { type: 'string' },
                  semester: { type: 'integer' },
                  bio: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Student account registered successfully.' },
          400: { description: 'Validation failed or missing required fields.' },
          409: { description: 'Account with this email already exists.' },
        },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Student Authentication',
        tags: ['Authentication'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Authenticated successfully with JWT token.' },
          401: { description: 'Invalid email or password.' },
        },
      },
    },
    '/auth/me': {
      get: {
        summary: 'Get Current Student Profile',
        tags: ['Authentication'],
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'Student profile returned.' },
          401: { description: 'Unauthorized / expired session.' },
        },
      },
    },
    '/auth/profile': {
      put: {
        summary: 'Update Academic Profile Settings',
        tags: ['Authentication'],
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  full_name: { type: 'string' },
                  college: { type: 'string' },
                  branch: { type: 'string' },
                  semester: { type: 'integer' },
                  bio: { type: 'string' },
                  avatar_url: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Profile updated.' },
          401: { description: 'Unauthorized.' },
        },
      },
    },
    '/groups': {
      get: {
        summary: 'List Study Groups',
        tags: ['Study Groups'],
        parameters: [
          { in: 'query', name: 'subject', schema: { type: 'string' } },
          { in: 'query', name: 'search', schema: { type: 'string' } },
          { in: 'query', name: 'my_groups', schema: { type: 'boolean' } },
        ],
        responses: {
          200: { description: 'List of accessible study groups.' },
        },
      },
      post: {
        summary: 'Create a New Study Group',
        tags: ['Study Groups'],
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'subject'],
                properties: {
                  name: { type: 'string' },
                  subject: { type: 'string' },
                  description: { type: 'string' },
                  is_private: { type: 'boolean', default: false },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Study group created successfully.' },
          400: { description: 'Validation failed.' },
          401: { description: 'Unauthorized.' },
        },
      },
    },
    '/groups/{id}': {
      get: {
        summary: 'Get Study Group Workspace Details',
        tags: ['Study Groups'],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Group details and member profiles.' },
          403: { description: 'Private group requires membership or invite code.' },
          404: { description: 'Group not found.' },
        },
      },
    },
    '/groups/join-code': {
      post: {
        summary: 'Join Study Group by 6-Character Invite Code',
        tags: ['Study Groups'],
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['invite_code'],
                properties: { invite_code: { type: 'string', minLength: 6, maxLength: 6 } },
              },
            },
          },
        },
        responses: {
          200: { description: 'Already a member.' },
          201: { description: 'Successfully joined study circle.' },
          404: { description: 'Invalid invite code.' },
        },
      },
    },
    '/groups/{id}/join': {
      post: {
        summary: 'Join a Public Study Group',
        tags: ['Study Groups'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Already a member.' },
          201: { description: 'Successfully joined.' },
          403: { description: 'Private group requires invite code.' },
        },
      },
    },
    '/groups/{id}/leave': {
      post: {
        summary: 'Leave Study Group',
        tags: ['Study Groups'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Successfully left the study group.' },
          400: { description: 'Not a member.' },
        },
      },
    },
    '/resources': {
      get: {
        summary: 'List Academic Resources',
        tags: ['Resources'],
        parameters: [
          { in: 'query', name: 'subject', schema: { type: 'string' } },
          { in: 'query', name: 'semester', schema: { type: 'integer' } },
          { in: 'query', name: 'resource_type', schema: { type: 'string' } },
          { in: 'query', name: 'search', schema: { type: 'string' } },
          { in: 'query', name: 'group_id', schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'List of learning resources.' },
        },
      },
      post: {
        summary: 'Upload Academic Material (PDF/DOC)',
        tags: ['Resources'],
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['title', 'subject', 'resource_type', 'file'],
                properties: {
                  title: { type: 'string' },
                  subject: { type: 'string' },
                  semester: { type: 'integer' },
                  resource_type: { type: 'string' },
                  description: { type: 'string' },
                  group_id: { type: 'string' },
                  file: { type: 'string', format: 'binary' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Material uploaded successfully.' },
          400: { description: 'Missing required metadata or file.' },
        },
      },
    },
    '/resources/{id}/vote': {
      post: {
        summary: 'Upvote / Toggle Vote on Resource',
        tags: ['Resources'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Vote toggled successfully.' },
          404: { description: 'Resource not found.' },
        },
      },
    },
    '/resources/{id}/download': {
      get: {
        summary: 'Download Academic Resource File',
        tags: ['Resources'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'File binary stream.', content: { 'application/octet-stream': {} } },
          401: { description: 'Unauthorized.' },
          404: { description: 'Resource or file not found.' },
        },
      },
    },
    '/chat/{groupId}/messages': {
      get: {
        summary: 'List Group Chat Messages',
        tags: ['Chat'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'groupId', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Messages list.' },
          403: { description: 'Requires group membership.' },
        },
      },
      post: {
        summary: 'Send Group Chat Message',
        tags: ['Chat'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'groupId', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['message'],
                properties: { message: { type: 'string' }, attachment_url: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          201: { description: 'Message sent.' },
        },
      },
    },
    '/discussions/group/{groupId}': {
      get: {
        summary: 'List Group Academic Q&A Threads',
        tags: ['Discussions'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'groupId', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Discussions list.' } },
      },
      post: {
        summary: 'Post Question Doubt to Study Circle',
        tags: ['Discussions'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'groupId', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['title', 'content'],
                properties: { title: { type: 'string' }, content: { type: 'string' } },
              },
            },
          },
        },
        responses: { 201: { description: 'Question posted.' } },
      },
    },
    '/discussions/{id}': {
      get: {
        summary: 'Get Discussion Thread and Answers',
        tags: ['Discussions'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Thread and replies.' } },
      },
    },
    '/discussions/{id}/replies': {
      post: {
        summary: 'Contribute Answer to Discussion',
        tags: ['Discussions'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['content'],
                properties: { content: { type: 'string' } },
              },
            },
          },
        },
        responses: { 201: { description: 'Answer posted.' } },
      },
    },
    '/discussions/{id}/replies/{replyId}/accept': {
      post: {
        summary: 'Mark Answer as Accepted Solution',
        tags: ['Discussions'],
        security: [{ BearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'string' } },
          { in: 'path', name: 'replyId', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Solution accepted.' },
          403: { description: 'Only question author can accept solutions.' },
        },
      },
    },
    '/sessions': {
      get: {
        summary: 'List Scheduled Study Sessions',
        tags: ['Study Sessions'],
        parameters: [{ in: 'query', name: 'groupId', schema: { type: 'string' } }],
        responses: { 200: { description: 'Study sessions list.' } },
      },
      post: {
        summary: 'Schedule a Live Collaborative Study Session',
        tags: ['Study Sessions'],
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['group_id', 'title', 'scheduled_start'],
                properties: {
                  group_id: { type: 'string' },
                  title: { type: 'string' },
                  description: { type: 'string' },
                  scheduled_start: { type: 'string', format: 'date-time' },
                  duration_minutes: { type: 'integer', default: 60 },
                  meeting_link: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Session scheduled.' } },
      },
    },
    '/sessions/{id}/rsvp': {
      post: {
        summary: 'RSVP to Study Session (going / interested)',
        tags: ['Study Sessions'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { status: { type: 'string', enum: ['going', 'interested'] } },
              },
            },
          },
        },
        responses: { 200: { description: 'RSVP registered.' } },
      },
    },
    '/ai/explain': {
      post: {
        summary: 'Explain Academic Concept (Google Gemini 2.5 Flash)',
        tags: ['AI Tutor'],
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['question'],
                properties: {
                  question: { type: 'string' },
                  subject: { type: 'string' },
                  context: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Pedagogical explanation.' } },
      },
    },
    '/ai/summarize': {
      post: {
        summary: 'Summarize Notes / Cheatsheets (Google Gemini)',
        tags: ['AI Tutor'],
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['text'],
                properties: {
                  text: { type: 'string', minLength: 20 },
                  title: { type: 'string' },
                  subject: { type: 'string' },
                  target_length: { type: 'string', enum: ['concise', 'detailed'] },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Synthesized summary.' } },
      },
    },
    '/ai/quiz': {
      post: {
        summary: 'Generate Multiple-Choice Practice Quiz (Google Gemini)',
        tags: ['AI Tutor'],
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['topic'],
                properties: {
                  topic: { type: 'string' },
                  subject: { type: 'string' },
                  count: { type: 'integer', default: 3 },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Interactive questions with answer keys.' } },
      },
    },
    '/v1': {
      get: {
        summary: 'Developer API v1 Root Discovery',
        tags: ['Developer API'],
        responses: { 200: { description: 'Available endpoints metadata.' } },
      },
    },
    '/v1/ai/tutor': {
      post: {
        summary: 'AI Curriculum Tutor Assistant',
        tags: ['Developer API', 'AI Tutor'],
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['prompt'],
                properties: {
                  prompt: { type: 'string' },
                  subject: { type: 'string' },
                  topic: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Curriculum explanation generated by Gemini AI.' } },
      },
    },
    '/v1/export/groups': {
      get: {
        summary: 'Export Study Groups JSON',
        tags: ['Developer API'],
        security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'page', schema: { type: 'integer' } },
          { in: 'query', name: 'limit', schema: { type: 'integer' } },
        ],
        responses: { 200: { description: 'Groups export payload.' } },
      },
    },
    '/v1/export/resources': {
      get: {
        summary: 'Export Learning Resources JSON',
        tags: ['Developer API'],
        security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'page', schema: { type: 'integer' } },
          { in: 'query', name: 'limit', schema: { type: 'integer' } },
        ],
        responses: { 200: { description: 'Resources export payload.' } },
      },
    },
    '/v1/keys': {
      get: {
        summary: 'List Personal API Keys',
        tags: ['Developer API'],
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: 'List of active and revoked API keys.' } },
      },
      post: {
        summary: 'Generate External API Key',
        tags: ['Developer API'],
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', example: 'CLI Study Sync Tool' },
                  scopes: { type: 'array', items: { type: 'string' }, default: ['read', 'write'] },
                  expires_in_days: { type: 'integer', example: 90 },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Generated raw key (displayed once).' } },
      },
    },
    '/v1/keys/{id}': {
      delete: {
        summary: 'Revoke API Key',
        tags: ['Developer API'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Key revoked.' } },
      },
    },
    '/v1/webhooks': {
      get: {
        summary: 'List Registered Webhooks',
        tags: ['Webhooks'],
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: 'List of webhook subscriptions.' } },
      },
      post: {
        summary: 'Register Event Webhook Endpoint',
        tags: ['Webhooks'],
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['url'],
                properties: {
                  url: { type: 'string', format: 'uri' },
                  events: { type: 'array', items: { type: 'string' }, default: ['*'] },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Webhook registered with signing secret.' } },
      },
    },
    '/v1/webhooks/{id}': {
      delete: {
        summary: 'Delete Webhook Subscription',
        tags: ['Webhooks'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Webhook removed.' } },
      },
    },
    '/v1/webhooks/{id}/test': {
      post: {
        summary: 'Dispatch Test Webhook Ping with HMAC Signature',
        tags: ['Webhooks'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Ping dispatched and delivery recorded.' } },
      },
    },
    '/v1/webhooks/{id}/deliveries': {
      get: {
        summary: 'Get Delivery Ledger for Webhook',
        tags: ['Webhooks'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Audit list of delivery attempts and HTTP statuses.' } },
      },
    },
    '/v1/groups': {
      get: {
        summary: 'REST Data Export - Study Groups',
        tags: ['Developer API'],
        security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'page', schema: { type: 'integer' } },
          { in: 'query', name: 'limit', schema: { type: 'integer' } },
        ],
        responses: { 200: { description: 'Paginated list of visible study circles.' } },
      },
    },
    '/v1/resources': {
      get: {
        summary: 'REST Data Export - Learning Resources',
        tags: ['Developer API'],
        security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'page', schema: { type: 'integer' } },
          { in: 'query', name: 'limit', schema: { type: 'integer' } },
        ],
        responses: { 200: { description: 'Paginated list of accessible learning materials.' } },
      },
    },
    '/v1/ai/explain': {
      post: {
        summary: 'AI Technical Concept Explanation',
        tags: ['Developer API', 'AI Tutor'],
        security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['question'],
                properties: {
                  question: { type: 'string' },
                  subject: { type: 'string' },
                  context: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Pedagogical breakdown and code examples.' } },
      },
    },
    '/api-keys': {
      get: {
        summary: 'List Student API Keys (Developer Portal)',
        tags: ['Developer Portal'],
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: 'List of active and revoked API keys.' } },
      },
      post: {
        summary: 'Create New Developer API Key',
        tags: ['Developer Portal'],
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string' },
                  scopes: { type: 'array', items: { type: 'string' } },
                  expires_in_days: { type: 'integer' },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Generated raw API key.' } },
      },
    },
    '/api-keys/{id}': {
      delete: {
        summary: 'Delete API Key',
        tags: ['Developer Portal'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Key deleted.' } },
      },
    },
    '/api-keys/{id}/revoke': {
      patch: {
        summary: 'Revoke API Key',
        tags: ['Developer Portal'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Key marked inactive.' } },
      },
    },
    '/webhooks': {
      get: {
        summary: 'List Registered Webhooks (Developer Portal)',
        tags: ['Webhooks'],
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: 'List of webhooks.' } },
      },
      post: {
        summary: 'Register New Webhook Endpoint',
        tags: ['Webhooks'],
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['url'],
                properties: {
                  url: { type: 'string', format: 'uri' },
                  description: { type: 'string' },
                  events: { type: 'array', items: { type: 'string' } },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Webhook registered with HMAC secret.' } },
      },
    },
    '/webhooks/{id}': {
      get: {
        summary: 'Get Webhook by ID',
        tags: ['Webhooks'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Webhook details.' } },
      },
      put: {
        summary: 'Update Webhook Endpoint or Events',
        tags: ['Webhooks'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  url: { type: 'string', format: 'uri' },
                  events: { type: 'array', items: { type: 'string' } },
                  is_active: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Updated webhook.' } },
      },
      delete: {
        summary: 'Delete Webhook',
        tags: ['Webhooks'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Webhook deleted.' } },
      },
    },
    '/webhooks/{id}/test': {
      post: {
        summary: 'Send Test Webhook Ping with HMAC Signature',
        tags: ['Webhooks'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Test ping delivery result.' } },
      },
    },
    '/webhooks/{id}/deliveries': {
      get: {
        summary: 'List Delivery Attempts for Webhook',
        tags: ['Webhooks'],
        security: [{ BearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Delivery ledger records.' } },
      },
    },
  },
};

export function setupSwagger(app) {
  app.get(['/api/docs/swagger.json', '/api-docs/json'], (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
  });

  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    customCss: '.swagger-ui .topbar { display: none }',
    customSiteTitle: 'BrainSync API Documentation',
  }));
}
