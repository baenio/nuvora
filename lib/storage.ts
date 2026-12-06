import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

type StorageConfig = {
  bucket: string;
  client: S3Client;
};

let cached: StorageConfig | null = null;

function getStorageConfig(): StorageConfig {
  if (cached) {
    return cached;
  }

  const region = process.env.AWS_REGION;
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
  const bucket = process.env.NEON_STORAGE_BUCKET ?? "nuvora";

  if (!region || !endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error("Die Neon-Objektspeicher-Konfiguration ist unvollständig.");
  }

  cached = {
    bucket,
    client: new S3Client({
      region,
      endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    }),
  };
  return cached;
}

export function normalizeStorageKey(reference: string): string {
  if (/^https?:\/\//i.test(reference)) {
    const pathname = new URL(reference).pathname;
    return decodeURIComponent(pathname.replace(/^\/+/, ""));
  }
  return reference.replace(/^\/+/, "");
}

export async function putStorageObject(
  key: string,
  body: Uint8Array | Buffer | string,
  contentType: string,
): Promise<string> {
  const { bucket, client } = getStorageConfig();
  const normalizedKey = normalizeStorageKey(key);
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: normalizedKey,
      Body: body,
      ContentType: contentType,
    }),
  );
  return normalizedKey;
}

export async function createStorageUploadUrl(
  key: string,
  contentType: string,
  expiresIn = 900,
): Promise<string> {
  const { bucket, client } = getStorageConfig();
  return getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: bucket,
      Key: normalizeStorageKey(key),
      ContentType: contentType,
    }),
    { expiresIn },
  );
}

export async function createStorageDownloadUrl(key: string, expiresIn = 900): Promise<string> {
  const { bucket, client } = getStorageConfig();
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: bucket,
      Key: normalizeStorageKey(key),
    }),
    { expiresIn },
  );
}

export async function headStorageObject(
  reference: string,
): Promise<{ size: number; contentType: string | undefined }> {
  const { bucket, client } = getStorageConfig();
  const result = await client.send(
    new HeadObjectCommand({
      Bucket: bucket,
      Key: normalizeStorageKey(reference),
    }),
  );
  return {
    size: result.ContentLength ?? 0,
    contentType: result.ContentType,
  };
}

export async function getStorageObject(reference: string): Promise<Uint8Array> {
  const { bucket, client } = getStorageConfig();
  const result = await client.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: normalizeStorageKey(reference),
    }),
  );
  if (!result.Body) {
    throw new Error("Die Datei wurde im Objektspeicher nicht gefunden.");
  }
  return new Uint8Array(await result.Body.transformToByteArray());
}

export async function deleteStorageObject(reference: string): Promise<void> {
  const { bucket, client } = getStorageConfig();
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: normalizeStorageKey(reference),
    }),
  );
}
