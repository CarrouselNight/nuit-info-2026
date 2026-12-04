#!/usr/bin/env node
// Passerelle pour les clients MCP qui ne parlent que par l'entrée/sortie standard (stdio).
// Elle relaie chaque message JSON-RPC vers le serveur du musée, qui doit tourner (npm start).
//   MUSEE_URL=http://localhost:3000/mcp MCP_TOKEN=... node mcp-stdio.js
import { createInterface } from 'node:readline';

const URL_MCP = process.env.MUSEE_URL || 'http://localhost:3000/mcp';
const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
if (process.env.MCP_TOKEN) headers.Authorization = `Bearer ${process.env.MCP_TOKEN}`;

createInterface({ input: process.stdin }).on('line', async (line) => {
  if (!line.trim()) return;
  let id = null;
  try {
    id = JSON.parse(line).id ?? null;
    const r = await fetch(URL_MCP, { method: 'POST', headers, body: line });
    const body = await r.text();
    if (body) process.stdout.write(`${body.trim()}\n`);
  } catch (err) {
    if (id !== null) process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32000, message: `Serveur du musée injoignable (${URL_MCP}) : ${err.message}` } })}\n`);
  }
});
