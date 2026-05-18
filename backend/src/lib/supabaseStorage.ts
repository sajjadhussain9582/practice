type SupabaseStorageConfig = {
  baseUrl: string;
  serviceRoleKey: string;
  documentsBucket: string;
  avatarsBucket: string;
};

type UploadFileInput = {
  bucket: string;
  path: string;
  body: Buffer;
  contentType?: string;
  cacheControl?: string;
};

type UploadedStorageObject = {
  bucket: string;
  path: string;
  publicUrl: string;
};

export class SupabaseStorageError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = 'SupabaseStorageError';
    this.status = status;
  }
}

function getSupabaseStorageConfig(): SupabaseStorageConfig | null {
  const baseUrl = process.env.SUPABASE_URL?.replace(/\/$/, '').trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const documentsBucket = process.env.SUPABASE_STORAGE_DOCUMENTS_BUCKET?.trim() || 'documents';
  const avatarsBucket = process.env.SUPABASE_STORAGE_AVATARS_BUCKET?.trim() || 'avatars';

  if (!baseUrl || !serviceRoleKey) {
    return null;
  }

  return {
    baseUrl,
    serviceRoleKey,
    documentsBucket,
    avatarsBucket,
  };
}

function getRequiredConfig(): SupabaseStorageConfig {
  const config = getSupabaseStorageConfig();
  if (!config) {
    throw new SupabaseStorageError(
      'Supabase storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
      500,
    );
  }

  return config;
}

function storageHeaders(config: SupabaseStorageConfig, contentType?: string): Record<string, string> {
  return {
    apikey: config.serviceRoleKey,
    Authorization: `Bearer ${config.serviceRoleKey}`,
    ...(contentType ? { 'Content-Type': contentType } : {}),
  };
}

function encodeObjectPath(path: string): string {
  return normalizeObjectPath(path)
    .split('/')
    .map(segment => encodeURIComponent(segment))
    .join('/');
}

export function normalizeObjectPath(path: string): string {
  return path
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
    .join('/');
}

export function sanitizeObjectName(fileName: string): string {
  return fileName
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '') || 'file';
}

export function toCamelCaseSegment(value: string): string {
  const parts = value
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map(part => part.toLowerCase());

  if (parts.length === 0) {
    return 'item';
  }

  return parts
    .map((part, index) =>
      index === 0 ? part : `${part[0]?.toUpperCase() ?? ''}${part.slice(1)}`,
    )
    .join('');
}

export function buildStoragePath(parts: Array<string | undefined | null>): string {
  return normalizeObjectPath(parts.filter((part): part is string => Boolean(part && part.trim())).join('/'));
}

export function getDocumentsBucket(): string {
  return getRequiredConfig().documentsBucket;
}

export function getAvatarsBucket(): string {
  return getRequiredConfig().avatarsBucket;
}

export function getPublicObjectUrl(bucket: string, path: string): string {
  const config = getRequiredConfig();
  return `${config.baseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/${encodeObjectPath(path)}`;
}

export function parseStoragePathFromPublicUrl(bucket: string, publicUrl: string | null | undefined): string | null {
  if (!publicUrl) {
    return null;
  }

  const config = getRequiredConfig();
  const expectedPrefix = `${config.baseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/`;
  if (!publicUrl.startsWith(expectedPrefix)) {
    return null;
  }

  const encodedPath = publicUrl.slice(expectedPrefix.length);
  return normalizeObjectPath(
    encodedPath
      .split('/')
      .map(segment => decodeURIComponent(segment))
      .join('/'),
  );
}

async function parseStorageError(response: Response, fallbackMessage: string): Promise<never> {
  const body = await response.json().catch(() => null);
  const message =
    typeof body === 'object' && body && 'message' in body && typeof body.message === 'string'
      ? body.message
      : typeof body === 'object' && body && 'error' in body && typeof body.error === 'string'
        ? body.error
        : fallbackMessage;

  throw new SupabaseStorageError(message, response.status);
}

export async function uploadStorageObject(input: UploadFileInput): Promise<UploadedStorageObject> {
  const config = getRequiredConfig();
  const normalizedPath = normalizeObjectPath(input.path);
  const uploadUrl = `${config.baseUrl}/storage/v1/object/${encodeURIComponent(input.bucket)}/${encodeObjectPath(normalizedPath)}`;

  const response = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      ...storageHeaders(config, input.contentType || 'application/octet-stream'),
      'x-upsert': 'false',
      ...(input.cacheControl ? { 'cache-control': input.cacheControl } : {}),
    },
    body: input.body,
  });

  if (!response.ok) {
    await parseStorageError(response, `Failed to upload object to bucket ${input.bucket}`);
  }

  return {
    bucket: input.bucket,
    path: normalizedPath,
    publicUrl: getPublicObjectUrl(input.bucket, normalizedPath),
  };
}

export async function deleteStorageObject(bucket: string, path: string): Promise<void> {
  const config = getRequiredConfig();
  const normalizedPath = normalizeObjectPath(path);

  const response = await fetch(`${config.baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodeObjectPath(normalizedPath)}`, {
    method: 'DELETE',
    headers: storageHeaders(config),
  });

  if (response.status === 404) {
    return;
  }

  if (!response.ok) {
    await parseStorageError(response, `Failed to delete object from bucket ${bucket}`);
  }
}

export async function deleteStorageObjectByPublicUrl(
  bucket: string,
  publicUrl: string | null | undefined,
): Promise<void> {
  const path = parseStoragePathFromPublicUrl(bucket, publicUrl);
  if (!path) {
    return;
  }

  await deleteStorageObject(bucket, path);
}

export async function replaceStorageObject(input: {
  bucket: string;
  previousPath?: string | null;
  nextPath: string;
  body: Buffer;
  contentType?: string;
  cacheControl?: string;
}): Promise<UploadedStorageObject> {
  if (input.previousPath) {
    await deleteStorageObject(input.bucket, input.previousPath);
  }

  return uploadStorageObject({
    bucket: input.bucket,
    path: input.nextPath,
    body: input.body,
    contentType: input.contentType,
    cacheControl: input.cacheControl,
  });
}