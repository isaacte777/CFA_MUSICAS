-- =====================================================================
-- SEED DE SERVICIOS PARA LA NUEVA BASE DE DATOS DE SUPABASE
-- Ejecuta este script en el SQL Editor de tu proyecto de Supabase
-- =====================================================================

INSERT INTO public.services (service_date, content, updated_at) VALUES
('2026-12-06', '{
  "roles": [
    {"name": "Teclado", "person": "Lucas Caballero"},
    {"name": "Eléctrica", "person": "David Aranda"},
    {"name": "Electroacústica", "person": "Noé Escobar"},
    {"name": "Batería", "person": "A confirmar"},
    {"name": "Bajo", "person": "Isaac Ortega"},
    {"name": "Multimedia", "person": "Yoel"},
    {"name": "Redes", "person": "Equipo Creativo"},
    {"name": "Sonido", "person": "A confirmar"}
  ],
  "voces": [
    "Heidy Fariña",
    "Damaris Ayala",
    "Gustavo Ayala"
  ],
  "sections": [
    {
      "title": "INICIO",
      "songs": [
        {"name": "Fue por amor (Cfa Music)", "source": "Db (Re bemol)", "lead": "Heidy", "note": ""}
      ]
    },
    {
      "title": "ALABANZAS",
      "songs": [
        {"name": "Glorioso dia (Passion, Kristian Stanfill)", "source": "D (Re)", "lead": "Gustavo", "note": ""},
        {"name": "Celebraremos (Cfa Music)", "source": "F# (Fa sostenido)", "lead": "Heidy", "note": ""},
        {"name": "Cristo eres hermoso (Toma tu lugar)", "source": "D (Re)", "lead": "Gustavo - Damaris", "note": ""}
      ]
    },
    {
      "title": "ADORACIÓN",
      "songs": [
        {"name": "Lo Harás Otra vez (Elevation Worship)", "source": "Bb (Si bemol)", "lead": "Gustavo", "note": ""}
      ]
    },
    {
      "title": "DIEZMOS Y OFRENDAS",
      "songs": [
        {"name": "Aleluya (Ingrid Rosario)", "source": "E (Mi)", "lead": "Damaris", "note": ""}
      ]
    },
    {
      "title": "SANTA CENA",
      "songs": [
        {"name": "Admirable (Julio Melgar ft Cristine D''Clario)", "source": "C (Do)", "lead": "Gustavo - Damaris", "note": ""}
      ]
    },
    {
      "title": "FINAL",
      "songs": [
        {"name": "A conversar", "source": "", "lead": "", "note": ""}
      ]
    }
  ]
}'::jsonb, now())

ON CONFLICT (service_date) DO UPDATE
SET content = EXCLUDED.content, updated_at = now();
