type SupabaseAdminUser = {
  id: string;
  email: string;
  user_metadata?: Record<string, unknown> | null;
};

export type SupabaseAuthProfile = {
  email: string;
  name?: string;
  role?: string;
  orgId?: string;
};

type SupabaseAdminConfig = {
  baseUrl: string;
  serviceRoleKey: string;
};

let hasWarnedAboutMissingSupabaseAdminConfig = false;

function getSupabaseAdminConfig(): SupabaseAdminConfig | null {
  const baseUrl = process.env.SUPABASE_URL?.replace(/\/$/, '').trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!baseUrl || !serviceRoleKey) {
    return null;
  }

  return { baseUrl, serviceRoleKey };
}

function getSupabaseApiKey(config: SupabaseAdminConfig): string {
  return config.serviceRoleKey;
}

function adminHeaders(config: SupabaseAdminConfig): Record<string, string> {
  return {
    apikey: getSupabaseApiKey(config),
    Authorization: `Bearer ${getSupabaseApiKey(config)}`,
    'Content-Type': 'application/json',
  };
}

async function listSupabaseUsersByEmail(
  config: SupabaseAdminConfig,
  email: string,
): Promise<SupabaseAdminUser | null> {
  const normalizedEmail = email.toLowerCase().trim();
  const perPage = 100;

  for (let page = 1; page <= 10; page += 1) {
    const response = await fetch(
      `${config.baseUrl}/auth/v1/admin/users?per_page=${perPage}&page=${page}`,
      {
        method: 'GET',
        headers: adminHeaders(config),
      },
    );

    if (!response.ok) {
      throw new Error(`Supabase admin user lookup failed (${response.status})`);
    }

    const body = (await response.json()) as any as { users?: SupabaseAdminUser[] };
    const users = body.users ?? [];
    const match = users.find((user) => user.email?.toLowerCase() === normalizedEmail);
    if (match) {
      return match;
    }

    if (users.length < perPage) {
      return null;
    }
  }

  return null;
}

async function createSupabaseUser(
  config: SupabaseAdminConfig,
  input: { email: string; password: string; name?: string; role?: string; orgId?: string },
): Promise<SupabaseAdminUser> {
  const response = await fetch(`${config.baseUrl}/auth/v1/admin/users`, {
    method: 'POST',
    headers: adminHeaders(config),
    body: JSON.stringify({
      email: input.email.toLowerCase().trim(),
      password: input.password,
      email_confirm: true,
      user_metadata: {
        name: input.name,
        role: input.role,
        orgId: input.orgId,
      },
    }),
  });

  const body: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof body?.message === 'string'
        ? body.message
        : typeof body?.error_description === 'string'
          ? body.error_description
          : `Supabase user creation failed (${response.status})`;
    throw new Error(message);
  }

  return (body.user ?? body) as SupabaseAdminUser;
}

async function updateSupabaseUser(
  config: SupabaseAdminConfig,
  userId: string,
  input: { password?: string; name?: string; role?: string; orgId?: string },
): Promise<SupabaseAdminUser> {
  const response = await fetch(`${config.baseUrl}/auth/v1/admin/users/${userId}`, {
    method: 'PUT',
    headers: adminHeaders(config),
    body: JSON.stringify({
      password: input.password,
      user_metadata: {
        name: input.name,
        role: input.role,
        orgId: input.orgId,
      },
    }),
  });

  const body: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof body?.message === 'string'
        ? body.message
        : typeof body?.error_description === 'string'
          ? body.error_description
          : `Supabase user update failed (${response.status})`;
    throw new Error(message);
  }

  return (body.user ?? body) as SupabaseAdminUser;
}

export async function upsertSupabaseAuthUser(input: {
  email: string;
  password: string;
  name?: string;
  role?: string;
  orgId?: string;
}): Promise<void> {
  const config = getSupabaseAdminConfig();
  if (!config) {
    if (!hasWarnedAboutMissingSupabaseAdminConfig) {
      hasWarnedAboutMissingSupabaseAdminConfig = true;
      console.warn(
        '[supabase-admin] Skipping login account provisioning because SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing.',
      );
    }
    return;
  }

  const normalizedEmail = input.email.toLowerCase().trim();
  const existing = await listSupabaseUsersByEmail(config, normalizedEmail);

  if (existing) {
    await updateSupabaseUser(config, existing.id, input);
    return;
  }

  try {
    await createSupabaseUser(config, {
      email: normalizedEmail,
      password: input.password,
      name: input.name,
      role: input.role,
      orgId: input.orgId,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Supabase user provisioning failed';
    if (/already registered|already exists|duplicate/i.test(message)) {
      const fallback = await listSupabaseUsersByEmail(config, normalizedEmail);
      if (fallback) {
        await updateSupabaseUser(config, fallback.id, input);
        return;
      }
    }
    throw error;
  }
}

export async function verifySupabasePasswordLogin(input: {
  email: string;
  password: string;
}): Promise<SupabaseAuthProfile | null> {
  const config = getSupabaseAdminConfig();
  if (!config) return null;

  const response = await fetch(`${config.baseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: getSupabaseApiKey(config),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: input.email.toLowerCase().trim(),
      password: input.password,
    }),
  });

  if (!response.ok) return null;

  const body: any = await response.json().catch(() => ({}));
  const accessToken = typeof body?.access_token === 'string' ? body.access_token : null;
  if (!accessToken) return null;

  const userResponse = await fetch(`${config.baseUrl}/auth/v1/user`, {
    method: 'GET',
    headers: {
      apikey: getSupabaseApiKey(config),
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!userResponse.ok) return { email: input.email.toLowerCase().trim() };

  const userBody: any = await userResponse.json().catch(() => ({}));
  return {
    email: typeof userBody?.email === 'string' ? userBody.email.toLowerCase().trim() : input.email.toLowerCase().trim(),
    name: typeof userBody?.user_metadata?.name === 'string' ? userBody.user_metadata.name : undefined,
    role: typeof userBody?.user_metadata?.role === 'string' ? userBody.user_metadata.role : undefined,
    orgId: typeof userBody?.user_metadata?.orgId === 'string' ? userBody.user_metadata.orgId : undefined,
  };
}
