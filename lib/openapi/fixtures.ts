export const openApi3 = `{
  "openapi": "3.0.3",
  "info": {
    "title": "Ticket Desk",
    "description": "Create and fetch tickets.",
    "version": "1.0.0"
  },
  "servers": [{ "url": "https://desk.example.com/api" }],
  "paths": {
    "/tickets/{id}": {
      "get": {
        "operationId": "getTicket",
        "summary": "Fetch a ticket",
        "parameters": [
          { "name": "id", "in": "path", "required": true, "schema": { "type": "string" } }
        ],
        "responses": { "200": { "description": "ok" } }
      }
    },
    "/tickets": {
      "post": {
        "operationId": "createTicket",
        "summary": "Create a ticket",
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": { "subject": { "type": "string" } }
              }
            }
          }
        },
        "responses": { "201": { "description": "created" } }
      }
    }
  }
}`;

export const swagger2 = `swagger: "2.0"
info:
  title: Legacy Lamp
  description: Toggle a lamp.
  version: "0.1.0"
host: lamps.internal
basePath: /v1
schemes:
  - https
paths:
  /lamps/{id}:
    parameters:
      - name: id
        in: path
        required: true
        type: string
    patch:
      operationId: setLamp
      summary: Set lamp power
      parameters:
        - in: body
          name: body
          schema:
            type: object
            properties:
              on:
                type: boolean
      responses:
        "200":
          description: ok
`;
