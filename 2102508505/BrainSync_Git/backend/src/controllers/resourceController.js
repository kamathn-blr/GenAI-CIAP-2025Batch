import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { supabase } from '../config/supabase.js';
import { db } from '../config/db.js';
import { config } from '../config/env.js';
import { dispatchWebhook } from '../services/webhookService.js';
import { hasGroupMembership } from '../middlewares/groupAuth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOCAL_UPLOADS_DIR = path.resolve(__dirname, '../../uploads');

const STORAGE_BUCKET = 'brainsync-resources';

function safeFileName(name = 'resource') {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-180) || 'resource';
}

export async function listResources(req, res, next) {
  try {
    const { subject, semester, resource_type, search, group_id } = req.query;
    let items = await db.collection('resources').find();
    const profiles = await db.collection('profiles').find();

    const groups = await db.collection('groups').find();
    const memberships = req.user ? await db.collection('group_members').find({ user_id: req.user.id }) : [];
    const memberGroupIds = new Set(memberships.map((membership) => membership.group_id));
    if (group_id) {
      const requestedGroup = groups.find((group) => group.id === group_id);
      if (!requestedGroup) return res.status(404).json({ success: false, error: 'Study group not found.' });
      if (!memberGroupIds.has(group_id)) {
        return res.status(403).json({ success: false, error: 'You must be a group member to view its resources.' });
      }
      items = items.filter((r) => r.group_id === group_id);
    } else {
      items = items.filter((resource) => !resource.group_id || memberGroupIds.has(resource.group_id));
    }

    if (subject && subject !== 'all') {
      items = items.filter((r) => r.subject?.toLowerCase() === subject.toLowerCase());
    }

    if (semester && semester !== 'all') {
      items = items.filter((r) => String(r.semester) === String(semester));
    }

    if (resource_type && resource_type !== 'all') {
      items = items.filter((r) => r.resource_type === resource_type);
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter(
        (r) =>
          r.title?.toLowerCase().includes(q) ||
          r.description?.toLowerCase().includes(q) ||
          r.subject?.toLowerCase().includes(q) ||
          r.file_name?.toLowerCase().includes(q)
      );
    }

    const votes = await db.collection('resource_votes').find();

    const enriched = items.map((r) => {
      const uploader = profiles.find((p) => p.id === r.uploader_id);
      const hasVoted = req.user
        ? votes.some((v) => v.resource_id === r.id && v.user_id === req.user.id)
        : false;
      const { storage_path, ...publicResource } = r;
      return {
        ...publicResource,
        uploader_name: uploader?.full_name || 'Student Member',
        uploader_college: uploader?.college || 'University',
        has_voted: hasVoted,
      };
    });

    enriched.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    res.json({
      success: true,
      count: enriched.length,
      resources: enriched,
    });
  } catch (err) {
    next(err);
  }
}

export async function uploadResource(req, res, next) {
  let uploadedObjectPath = null;
  let createdResourceId = null;
  try {
    const { title, description, subject, semester, resource_type, group_id } = req.body;
    const file = req.file;

    if (!supabase && config.nodeEnv === 'production') {
      return res.status(503).json({ success: false, error: 'File storage is not configured. Please contact the BrainSync administrator.' });
    }
    if (!file) {
      return res.status(400).json({ success: false, error: 'Please select a file to upload.' });
    }
    if (!title?.trim() || !subject?.trim() || !resource_type?.trim()) {
      return res.status(400).json({ success: false, error: 'Resource title, subject, and material type are required.' });
    }
    if (group_id && !(await hasGroupMembership(req.user.id, group_id))) {
      return res.status(403).json({ success: false, error: 'You must be a member of the selected group to upload resources.' });
    }

    const originalName = safeFileName(file.originalname);
    uploadedObjectPath = `${req.user.id}/${crypto.randomUUID()}-${originalName}`;

    if (supabase) {
      const { error: storageError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(uploadedObjectPath, file.buffer, {
          contentType: file.mimetype || 'application/octet-stream',
          cacheControl: '3600',
          upsert: false,
        });
      if (storageError) {
        const error = new Error(`File upload failed: ${storageError.message}`);
        error.statusCode = 502;
        throw error;
      }
    } else {
      if (!fs.existsSync(LOCAL_UPLOADS_DIR)) {
        fs.mkdirSync(LOCAL_UPLOADS_DIR, { recursive: true });
      }
      const localFilePath = path.join(LOCAL_UPLOADS_DIR, path.basename(uploadedObjectPath));
      fs.writeFileSync(localFilePath, file.buffer);
    }

    const newResource = await db.collection('resources').create({
      title: title.trim(),
      description: description?.trim() || '',
      subject: subject.trim(),
      semester: parseInt(semester, 10) || 1,
      resource_type: resource_type.trim(),
      file_name: originalName,
      file_size: file.size,
      file_mime_type: file.mimetype || 'application/octet-stream',
      file_url: null,
      storage_path: uploadedObjectPath,
      uploader_id: req.user.id,
      group_id: group_id || null,
      download_count: 0,
      upvotes_count: 0,
    });
    createdResourceId = newResource.id;

    const fileUrl = `/api/resources/${newResource.id}/download`;
    await db.collection('resources').update(newResource.id, { file_url: fileUrl });
    const { storage_path, ...safeResource } = { ...newResource, file_url: fileUrl };

    dispatchWebhook('resource.created', {
      resource_id: newResource.id,
      title: newResource.title,
      subject: newResource.subject,
      uploader_id: req.user.id,
      group_id: newResource.group_id,
    });

    return res.status(201).json({
      success: true,
      message: 'Learning resource uploaded successfully!',
      resource: safeResource,
    });
  } catch (err) {
    if (createdResourceId) {
      try {
        await db.collection('resources').delete(createdResourceId);
      } catch (cleanupError) {
        console.error('[DB] Failed to clean up an incomplete resource record:', cleanupError.message);
      }
    }
    if (uploadedObjectPath && supabase) {
      const { error: cleanupError } = await supabase.storage.from(STORAGE_BUCKET).remove([uploadedObjectPath]);
      if (cleanupError) console.error('[Storage] Failed to clean up an incomplete upload:', cleanupError.message);
    }
    return next(err);
  }
}

export async function voteResource(req, res, next) {
  try {
    const { id } = req.params;
    const resource = await db.collection('resources').findById(id);
    if (!resource) {
      return res.status(404).json({ success: false, error: 'Resource not found.' });
    }
    if (resource.group_id && !(await hasGroupMembership(req.user.id, resource.group_id))) {
      return res.status(403).json({ success: false, error: 'You must be a group member to vote on this resource.' });
    }

    const existingVote = await db.collection('resource_votes').findOne({
      resource_id: id,
      user_id: req.user.id,
    });

    let newCount = resource.upvotes_count || 0;

    if (existingVote) {
      await db.collection('resource_votes').delete(existingVote.id);
      newCount = Math.max(0, newCount - 1);
    } else {
      await db.collection('resource_votes').create({
        resource_id: id,
        user_id: req.user.id,
        vote_type: 1,
      });
      newCount += 1;
    }

    await db.collection('resources').update(id, { upvotes_count: newCount });

    res.json({
      success: true,
      has_voted: !existingVote,
      upvotes_count: newCount,
    });
  } catch (err) {
    next(err);
  }
}

export async function downloadResource(req, res, next) {
  try {
    const { id } = req.params;
    const resource = await db.collection('resources').findById(id);
    if (!resource) {
      return res.status(404).json({ success: false, error: 'Resource not found.' });
    }
    if (resource.group_id && !(await hasGroupMembership(req.user?.id, resource.group_id))) {
      return res.status(403).json({ success: false, error: 'You must be a group member to download this resource.' });
    }
    let fileBuffer;
    if (supabase && resource.storage_path) {
      const { data: fileBlob, error: storageError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .download(resource.storage_path);
      if (storageError || !fileBlob) {
        console.error('[Storage] Download failed:', storageError?.message || 'File not found');
        return res.status(404).json({ success: false, error: 'The uploaded file could not be found in storage.' });
      }
      fileBuffer = Buffer.from(await fileBlob.arrayBuffer());
    } else {
      const localFileName = path.basename(resource.storage_path || resource.file_name || '');
      const localFilePath = path.join(LOCAL_UPLOADS_DIR, localFileName);
      if (fs.existsSync(localFilePath)) {
        fileBuffer = fs.readFileSync(localFilePath);
      } else {
        return res.status(404).json({ success: false, error: 'The uploaded file is unavailable. Please contact the uploader.' });
      }
    }
    await db.collection('resources').update(id, {
      download_count: (resource.download_count || 0) + 1,
    });
    res.setHeader('Content-Type', resource.file_mime_type || 'application/octet-stream');
    res.setHeader('Content-Length', String(fileBuffer.length));
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName(resource.file_name)}"`);
    return res.send(fileBuffer);
  } catch (err) {
    return next(err);
  }
}
