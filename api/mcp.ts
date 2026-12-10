import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { BUILTIN_EXERCISES } from '../src/data/exercises.ts';
import { CATALOG_NAMES } from '../src/data/exerciseCatalogNames.ts';
import { YOGA_POSES } from '../src/data/yoga.ts';
import catalog from '../public/exercises_db.json' with { type: 'json' };

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const pagination = {
  limit: z.number().int().min(1).max(50).default(20),
  offset: z.number().int().min(0).max(10000).default(0),
};
const routineFields = 'id, title, folder_id, notes, exercises, updated_at';
const workoutFields = 'id, routine_id, title, notes, started_at, ended_at, duration_sec, total_volume, total_sets, exercises, prs';

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const catalogByName = new Map(catalog.map((exercise) => [normalize(exercise.name), exercise]));
const builtins = [...BUILTIN_EXERCISES, ...YOGA_POSES].map((exercise) => {
  const match = catalogByName.get(normalize(CATALOG_NAMES[exercise.id] ?? exercise.name));
  return {
    ...exercise,
    images: exercise.images ?? match?.images,
    instructions: exercise.instructions ?? match?.instructions,
  };
});
const builtinNames = new Set(builtins.map((exercise) => normalize(exercise.name)));
const library = [...builtins, ...catalog.filter((exercise) => !builtinNames.has(normalize(exercise.name)))];

function result(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value) }] };
}

function queryError() {
  return { isError: true, content: [{ type: 'text' as const, text: 'Kilo could not read this data. Try again.' }] };
}

function createServer(supabase: SupabaseClient, userId: string) {
  const server = new McpServer({ name: 'kilo', version: '1.0.0' });

  server.registerTool('list_routines', {
    description: 'List your synced Kilo routines, most recently updated first. Use get_routine for exercises and sets.',
    inputSchema: pagination,
    annotations: readOnly,
  }, async ({ limit, offset }) => {
    const { data, error } = await supabase.from('routines')
      .select('id, title, folder_id, updated_at').eq('user_id', userId)
      .order('updated_at', { ascending: false }).order('id').range(offset, offset + limit);
    if (error) return queryError();
    return result({ routines: data.slice(0, limit), nextOffset: data.length > limit ? offset + limit : null });
  });

  server.registerTool('get_routine', {
    description: 'Read a synced routine and its ordered exercises, sets, rest times and notes.',
    inputSchema: { id: z.string().min(1).max(200) },
    annotations: readOnly,
  }, async ({ id }) => {
    const { data, error } = await supabase.from('routines').select(routineFields)
      .eq('user_id', userId).eq('id', id).maybeSingle();
    return error ? queryError() : result({ routine: data });
  });

  server.registerTool('list_workouts', {
    description: 'List your synced workout history, newest first. Dates are UTC. The until date is exclusive.',
    inputSchema: { ...pagination, since: z.iso.date().optional(), until: z.iso.date().optional() },
    annotations: readOnly,
  }, async ({ limit, offset, since, until }) => {
    if (since && until && since >= until) {
      return { isError: true, content: [{ type: 'text', text: 'The since date must be before the until date.' }] };
    }
    let query = supabase.from('workouts')
      .select('id, routine_id, title, started_at, ended_at, duration_sec, total_volume, total_sets')
      .eq('user_id', userId);
    if (since) query = query.gte('started_at', `${since}T00:00:00Z`);
    if (until) query = query.lt('started_at', `${until}T00:00:00Z`);
    const { data, error } = await query.order('started_at', { ascending: false }).order('id').range(offset, offset + limit);
    if (error) return queryError();
    return result({ workouts: data.slice(0, limit), nextOffset: data.length > limit ? offset + limit : null });
  });

  server.registerTool('get_workout', {
    description: 'Read one synced workout, including its sets, notes and personal records.',
    inputSchema: { id: z.string().min(1).max(200) },
    annotations: readOnly,
  }, async ({ id }) => {
    const { data, error } = await supabase.from('workouts').select(workoutFields)
      .eq('user_id', userId).eq('id', id).maybeSingle();
    return error ? queryError() : result({ workout: data });
  });

  server.registerTool('search_exercises', {
    description: 'Search the Kilo exercise catalog and your synced custom exercises. Use get_exercise for instructions.',
    inputSchema: { ...pagination, query: z.string().trim().max(100).default('') },
    annotations: readOnly,
  }, async ({ query, limit, offset }) => {
    const { data, error } = await supabase.from('custom_exercises').select('id, name, muscle_group, equipment')
      .eq('user_id', userId).order('id');
    if (error) return queryError();
    const custom = data.map((exercise) => ({
      id: exercise.id, name: exercise.name, muscleGroup: exercise.muscle_group, equipment: exercise.equipment,
    }));
    const needle = normalize(query);
    const matches = [...custom, ...library].filter((exercise) =>
      normalize(`${exercise.name} ${exercise.muscleGroup} ${exercise.equipment}`).includes(needle));
    const page = matches.slice(offset, offset + limit).map(({ id, name, muscleGroup, equipment }) =>
      ({ id, name, muscleGroup, equipment }));
    return result({ exercises: page, nextOffset: offset + limit < matches.length ? offset + limit : null });
  });

  server.registerTool('get_exercise', {
    description: 'Read a catalog or custom exercise by ID, including available instructions and demo links.',
    inputSchema: { id: z.string().min(1).max(200) },
    annotations: readOnly,
  }, async ({ id }) => {
    const { data, error } = await supabase.from('custom_exercises').select('id, name, muscle_group, equipment, notes')
      .eq('user_id', userId).eq('id', id).maybeSingle();
    if (error) return queryError();
    return result({ exercise: data
      ? { id: data.id, name: data.name, muscleGroup: data.muscle_group, equipment: data.equipment, notes: data.notes }
      : library.find((exercise) => exercise.id === id) ?? null });
  });
  return server;
}

async function handler(request: Request): Promise<Response> {
  const site = process.env.KILO_MCP_ORIGIN;
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (process.env.KILO_MCP_ENABLED !== 'true' || !site || !url || !key) {
    return Response.json({ error: 'Kilo MCP is disabled.' }, { status: 503 });
  }

  const origin = request.headers.get('origin');
  const resource = new URL('/api/mcp', site);
  const metadata = new URL('/.well-known/oauth-protected-resource/api/mcp', site);
  const issuer = new URL('/auth/v1', url).href;
  const headers = { 'Cache-Control': 'no-store' };
  const requestUrl = new URL(request.url);
  if (request.method === 'GET' && (requestUrl.pathname.includes('oauth-protected-resource') || requestUrl.searchParams.get('metadata') === '1')) {
    return Response.json({
      resource: resource.href,
      resource_name: 'Kilo',
      authorization_servers: [issuer],
      bearer_methods_supported: ['header'],
    }, { headers: { ...headers, 'Access-Control-Allow-Origin': '*' } });
  }
  if (origin && origin !== resource.origin) {
    return Response.json({ error: 'Origin is not allowed.' }, { status: 403, headers });
  }
  const challenge = (invalid = false) => Response.json({ error: 'Sign in to Kilo to connect.' }, {
    status: 401,
    headers: { ...headers, 'WWW-Authenticate': `Bearer resource_metadata="${metadata.href}"${invalid ? ', error="invalid_token"' : ''}` },
  });
  const bearer = /^Bearer ([^\s]+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!bearer) return challenge();

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${bearer}` } },
  });
  const { data, error } = await supabase.auth.getClaims(bearer);
  const claims = data?.claims;
  if (error || !claims?.sub || claims.iss !== issuer || claims.role !== 'authenticated' ||
      typeof claims.client_id !== 'string' || !claims.client_id) return challenge(true);

  const server = createServer(supabase, claims.sub);
  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
    maxRequestBodySize: 64 * 1024,
  });
  await server.connect(transport);
  try {
    if (request.method === 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'POST' } });
    const response = await transport.handleRequest(request);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } finally {
    await server.close();
  }
}

export default { fetch: handler };
