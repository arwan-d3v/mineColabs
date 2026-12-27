import { createHash, createHmac } from 'crypto';

export interface S3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
}

function sha256Hex(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeS3Path(key: string): string {
  return key
    .replace(/^\/+/, '')
    .split('/')
    .map((seg) => encodeRfc3986(seg))
    .join('/');
}

function formatAmzDate(now: Date): { amzDate: string; dateStamp: string } {
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso, // YYYYMMDDTHHMMSSZ
    dateStamp: iso.slice(0, 8), // YYYYMMDD
  };
}

function deriveSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region: string,
  service = 's3',
): Buffer {
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  return hmacSha256(kService, 'aws4_request');
}

export function buildS3ObjectUrl(
  config: Pick<S3Config, 'endpoint' | 'bucket' | 'forcePathStyle'>,
  key: string,
): { url: URL; canonicalUri: string } {
  const base = new URL(config.endpoint);
  const encodedKey = encodeS3Path(key);
  const encodedBucket = encodeRfc3986(config.bucket);
  const forcePath = config.forcePathStyle !== false;

  if (forcePath) {
    const basePath = base.pathname.replace(/\/+$/, '');
    const canonicalUri = `${basePath}/${encodedBucket}/${encodedKey}`;
    const url = new URL(`${base.origin}${canonicalUri}`);
    return { url, canonicalUri };
  }

  const hostUrl = new URL(base.toString());
  hostUrl.hostname = `${config.bucket}.${base.hostname}`;
  const basePath = hostUrl.pathname.replace(/\/+$/, '');
  const canonicalUri = `${basePath}/${encodedKey}`;
  const url = new URL(`${hostUrl.origin}${canonicalUri}`);
  return { url, canonicalUri };
}

export function signS3Request(params: {
  config: S3Config;
  method: 'PUT' | 'GET' | 'DELETE' | 'HEAD';
  key: string;
  body?: Buffer;
  contentType?: string;
  now?: Date;
}): { url: string; headers: Record<string, string> } {
  const { config, method, key, body, contentType } = params;
  const now = params.now ?? new Date();
  const region = config.region || 'auto';
  const { amzDate, dateStamp } = formatAmzDate(now);
  const { url, canonicalUri } = buildS3ObjectUrl(config, key);
  const payloadHash = body ? sha256Hex(body) : sha256Hex('');

  const headerMap: Record<string, string> = {
    host: url.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (contentType) {
    headerMap['content-type'] = contentType;
  }

  const sortedKeys = Object.keys(headerMap).sort();
  const canonicalHeaders = sortedKeys
    .map((k) => `${k}:${headerMap[k].trim()}\n`)
    .join('');
  const signedHeaders = sortedKeys.join(';');

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = deriveSigningKey(config.secretAccessKey, dateStamp, region, 's3');
  const signature = createHmac('sha256', signingKey)
    .update(stringToSign)
    .digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const outHeaders: Record<string, string> = {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: authorization,
  };
  if (contentType) {
    outHeaders['Content-Type'] = contentType;
  }

  return { url: url.toString(), headers: outHeaders };
}

export function buildS3PresignedGetUrl(params: {
  config: S3Config;
  key: string;
  expiresInSeconds?: number;
  responseContentDisposition?: string;
  now?: Date;
}): string {
  const { config, key, responseContentDisposition } = params;
  const now = params.now ?? new Date();
  const region = config.region || 'auto';
  const expires = Math.min(Math.max(Math.floor(params.expiresInSeconds ?? 900), 60), 86400);
  const { amzDate, dateStamp } = formatAmzDate(now);
  const { url, canonicalUri } = buildS3ObjectUrl(config, key);

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const queryParams: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${config.accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expires),
    'X-Amz-SignedHeaders': 'host',
  };
  if (responseContentDisposition) {
    queryParams['response-content-disposition'] = responseContentDisposition;
  }

  const canonicalQuery = Object.keys(queryParams)
    .sort()
    .map((k) => `${encodeRfc3986(k)}=${encodeRfc3986(queryParams[k])}`)
    .join('&');

  const canonicalHeaders = `host:${url.host}\n`;
  const canonicalRequest = [
    'GET',
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = deriveSigningKey(config.secretAccessKey, dateStamp, region, 's3');
  const signature = createHmac('sha256', signingKey)
    .update(stringToSign)
    .digest('hex');

  return `${url.origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}
