import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

export const contract = parse(
  readFileSync('docs/reference/docs/api-doc/openapi/menu.openapi.yaml', 'utf8'),
);

// Validate the schema keywords used by this specific OpenAPI 3.0 contract.
// This is deliberately not advertised as a general OpenAPI validator.
export function validateSchema(value, input, path = '$') {
  const schema = input.$ref
    ? input.$ref
        .slice(2)
        .split('/')
        .reduce((object, key) => object[key], contract)
    : input;
  const errors = [];
  if (value === null && schema.nullable) return errors;
  const fail = (reason) => errors.push(`${path}: ${reason}`);
  if (schema.type === 'object') {
    if (value === null || typeof value !== 'object' || Array.isArray(value))
      return [`${path}: expected object`];
    for (const key of schema.required ?? [])
      if (!Object.hasOwn(value, key)) fail(`missing ${key}`);
    if (
      schema.minProperties !== undefined &&
      Object.keys(value).length < schema.minProperties
    )
      fail('too few properties');
    for (const [key, child] of Object.entries(value)) {
      if (schema.properties?.[key])
        errors.push(
          ...validateSchema(child, schema.properties[key], `${path}.${key}`),
        );
      else if (schema.additionalProperties === false)
        fail(`unexpected property ${key}`);
    }
  } else if (schema.type === 'array') {
    if (!Array.isArray(value)) return [`${path}: expected array`];
    value.forEach((item, index) =>
      errors.push(...validateSchema(item, schema.items, `${path}[${index}]`)),
    );
  } else if (schema.type === 'string') {
    if (typeof value !== 'string') return [`${path}: expected string`];
    if (schema.minLength !== undefined && [...value].length < schema.minLength)
      fail('string too short');
    if (schema.maxLength !== undefined && [...value].length > schema.maxLength)
      fail('string too long');
    if (
      schema.format === 'uuid' &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        value,
      )
    )
      fail('invalid UUID');
    if (
      schema.format === 'date-time' &&
      (!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
        !Number.isFinite(Date.parse(value)))
    )
      fail('invalid date-time');
  } else if (schema.type === 'integer') {
    if (!Number.isSafeInteger(value)) return [`${path}: expected safe integer`];
    if (schema.minimum !== undefined && value < schema.minimum)
      fail('below minimum');
    if (schema.maximum !== undefined && value > schema.maximum)
      fail('above maximum');
  } else if (schema.type !== undefined) {
    throw new Error('Unsupported contract schema type');
  }
  if (schema.enum && !schema.enum.includes(value)) fail('not in enum');
  return errors;
}

export function responseErrors(method, path, status, body) {
  if (path === '/health') {
    return JSON.stringify(body) ===
      JSON.stringify({ data: { status: 'ok', service: 'menu-service' } })
      ? []
      : ['Health response differs from the documented liveness response'];
  }
  const template = path
    .split('?')[0]
    .replace(/\/(?:[0-9a-f-]{36}|invalid-uuid)(?=\/|$)/i, '/{id}');
  const schema =
    contract.paths[template]?.[method.toLowerCase()]?.responses[String(status)]
      ?.content?.['application/json']?.schema;
  return schema
    ? validateSchema(body, schema)
    : [`Undocumented response ${method} ${template} ${status}`];
}
