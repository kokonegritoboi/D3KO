# D3KO

Plataforma todo-en-uno para fiestas privadas bajo invitación, operación en puerta/barra/mesas/caja y experiencia musical sincronizada **EKO** (modo sin pantallas + ruleta de premios).

## Módulos principales

- **`/`**: Hub de acceso rápido.
- **`/boleto`**: Boleto virtual QR, árbol de invitación (`Miembro` -> `Invitado`), contador de asistencias para ascenso y emisión de invitaciones según el límite configurable del evento.
- **`/eko`**: Módulo de música sincronizada en vivo y Modo Enfoque sin penalizaciones, con tickets para **Ruleta de premios** y acceso integrado a pedidos sin cortar el audio.
- **`/pedir`**: Pedidos desde el teléfono por QR de mesa (`?mesa=M1`) o retiro en barra con código temporal con expiración.
- **`/panel`**: Consola operativa para staff (**Puerta** con aforo en vivo, **Barra & Recetas** con descuento de materia prima, **Meseros**, **Caja & Reparto** y **EKO / DJ**).
- **`/staff/registro/[token]`**: Alta de staff mediante enlace privado con rol pre-asignado y expiración.

## Setup rápido

1. Copia `.env.local.example` a `.env.local` con tus credenciales de Supabase.
2. Ejecuta `supabase_schema.sql` en el SQL Editor de tu proyecto Supabase.
3. Corre `npm install && npm run dev`.
