'use server';

import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { courseStatusSchema, roleUpdateSchema } from '@/lib/validation';

export async function updateCourseStatusAction(formData: FormData) {
  const session = await requireRole(['admin'], '/admin');
  const parsed = courseStatusSchema.safeParse({
    courseId: formData.get('courseId'),
    status: formData.get('status'),
  });
  if (!parsed.success) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from('courses')
    .update({ status: parsed.data.status })
    .eq('id', parsed.data.courseId);

  if (!error) {
    await supabase.from('audit_events').insert({
      actor_id: session.user.id,
      action: `course.${parsed.data.status}`,
      target_type: 'course',
      target_id: parsed.data.courseId,
      metadata: { status: parsed.data.status },
    });
  }

  revalidatePath('/admin');
  revalidatePath('/classroom');
}

export async function updateUserRoleAction(formData: FormData) {
  const session = await requireRole(['admin'], '/admin');
  const parsed = roleUpdateSchema.safeParse({
    userId: formData.get('userId'),
    role: formData.get('role'),
    suspended: formData.get('suspended') === 'true',
  });
  if (!parsed.success) return;
  if (
    parsed.data.userId === session.user.id &&
    (parsed.data.suspended || parsed.data.role !== 'admin')
  ) {
    return;
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('user_roles')
    .update({
      role: parsed.data.role,
      suspended_at: parsed.data.suspended ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', parsed.data.userId);

  if (!error) {
    await supabase.from('audit_events').insert({
      actor_id: session.user.id,
      action: 'user_role.updated',
      target_type: 'user',
      target_id: parsed.data.userId,
      metadata: { role: parsed.data.role, suspended: parsed.data.suspended },
    });
  }

  revalidatePath('/admin');
}
