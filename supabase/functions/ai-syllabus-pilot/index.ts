import { createHandler } from './pilot.ts';
Deno.serve(createHandler((name) => Deno.env.get(name)));
