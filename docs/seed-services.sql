-- =====================================================================
-- SEED DE SERVICIOS PARA LA NUEVA BASE DE DATOS DE SUPABASE
-- Ejecuta este script en el SQL Editor de tu proyecto de Supabase
-- para insertar automáticamente todas las listas de noviembre y diciembre.
-- =====================================================================

INSERT INTO public.services (service_date, content, updated_at) VALUES
('2026-11-08', '{
  "roles": [
    {"name": "Teclado", "person": "Track"},
    {"name": "Guitarra Eléctrica", "person": "Track"},
    {"name": "Guitarra Acústica", "person": "Rubén"},
    {"name": "Batería", "person": "Track"},
    {"name": "Bajo", "person": "Isaac"},
    {"name": "Multimedia", "person": "Yoel"},
    {"name": "Redes", "person": "Equipo Creativo"},
    {"name": "Sonido", "person": "Santiago"}
  ],
  "voces": ["Rubén", "Cecia", "Luz"],
  "sections": [
    {"title": "INICIO", "songs": [{"name": "Júbilo", "source": "MSM", "lead": "Rubén", "note": ""}]},
    {"title": "ALABANZAS", "songs": [
      {"name": "En ti", "source": "Cfa Music", "lead": "Cecia", "note": ""},
      {"name": "Hoy Danzo", "source": "Cfa Music", "lead": "Rubén", "note": ""},
      {"name": "No has perdido", "source": "Elevation Worship", "lead": "Cecia - Rubén", "note": ""}
    ]},
    {"title": "ADORACIONES", "songs": [{"name": "Como no voy a creer?", "source": "Cristine D''Clario", "lead": "Luz - Rubén", "note": ""}]},
    {"title": "DIEZMOS Y OFRENDAS", "songs": [{"name": "Celebraremos", "source": "Cfa Music", "lead": "Luz", "note": ""}]},
    {"title": "FINAL", "songs": [{"name": "A conversar", "source": "", "lead": "", "note": ""}]}
  ]
}'::jsonb, now()),

('2026-11-14', '{
  "roles": [
    {"name": "Teclado", "person": "Track"},
    {"name": "Guitarra Eléctrica", "person": "Track"},
    {"name": "Guitarra Acústica", "person": "Rubén"},
    {"name": "Batería", "person": "Track"},
    {"name": "Bajo", "person": "Isaac"},
    {"name": "Multimedia", "person": "Yoel"},
    {"name": "Redes", "person": "Equipo Creativo"},
    {"name": "Sonido", "person": "Santiago"}
  ],
  "voces": ["Rubén", "Cecia", "Luz"],
  "sections": [
    {"title": "INICIO", "songs": [{"name": "Alegría", "source": "Cfa Music", "lead": "Cecia", "note": ""}]},
    {"title": "ALABANZAS", "songs": [
      {"name": "Bendeciré", "source": "Danilo Montero", "lead": "Rubén", "note": ""},
      {"name": "Corre", "source": "Cfa Music", "lead": "Luz", "note": ""}
    ]},
    {"title": "ADORACIONES", "songs": [
      {"name": "Cuán grande es Él", "source": "Chris Tomlin", "lead": "Cecia - Rubén", "note": ""},
      {"name": "Tu gracia me basta", "source": "Marcos Witt", "lead": "Luz", "note": ""}
    ]},
    {"title": "DIEZMOS Y OFRENDAS", "songs": [{"name": "Ofrenda de alabanza", "source": "Cfa Music", "lead": "Rubén", "note": ""}]},
    {"title": "FINAL", "songs": [{"name": "Bendición", "source": "", "lead": "Todo el equipo", "note": ""}]}
  ]
}'::jsonb, now()),

('2026-11-22', '{
  "roles": [
    {"name": "Teclado", "person": "Track"},
    {"name": "Guitarra Eléctrica", "person": "Track"},
    {"name": "Guitarra Acústica", "person": "Rubén"},
    {"name": "Batería", "person": "Track"},
    {"name": "Bajo", "person": "Isaac"},
    {"name": "Multimedia", "person": "Yoel"},
    {"name": "Redes", "person": "Equipo Creativo"},
    {"name": "Sonido", "person": "Santiago"}
  ],
  "voces": ["Rubén", "Cecia", "Luz"],
  "sections": [
    {"title": "INICIO", "songs": [{"name": "Júbilo", "source": "MSM", "lead": "Rubén", "note": ""}]},
    {"title": "ALABANZAS", "songs": [
      {"name": "En ti", "source": "Cfa Music", "lead": "Cecia", "note": ""},
      {"name": "Hoy Danzo", "source": "Cfa Music", "lead": "Rubén", "note": ""},
      {"name": "No has perdido", "source": "Elevation Worship", "lead": "Cecia - Rubén", "note": ""}
    ]},
    {"title": "ADORACIONES", "songs": [{"name": "Como no voy a creer?", "source": "Cristine D''Clario", "lead": "Luz - Rubén", "note": ""}]},
    {"title": "DIEZMOS Y OFRENDAS", "songs": [{"name": "Celebraremos", "source": "Cfa Music", "lead": "Luz", "note": ""}]},
    {"title": "FINAL", "songs": [{"name": "A conversar", "source": "", "lead": "", "note": ""}]}
  ]
}'::jsonb, now()),

('2026-11-28', '{
  "roles": [
    {"name": "Teclado", "person": "Track"},
    {"name": "Guitarra Eléctrica", "person": "Track"},
    {"name": "Guitarra Acústica", "person": "Rubén"},
    {"name": "Batería", "person": "Track"},
    {"name": "Bajo", "person": "Isaac"},
    {"name": "Multimedia", "person": "Yoel"},
    {"name": "Redes", "person": "Equipo Creativo"},
    {"name": "Sonido", "person": "Santiago"}
  ],
  "voces": ["Cecia", "Luz"],
  "sections": [
    {"title": "INICIO", "songs": [{"name": "Casa de alabanza", "source": "Cfa Music", "lead": "Luz", "note": ""}]},
    {"title": "ALABANZAS", "songs": [
      {"name": "Tu amor no se acaba", "source": "Miel San Marcos", "lead": "Cecia", "note": ""},
      {"name": "Fiel", "source": "Cfa Music", "lead": "Rubén", "note": ""}
    ]},
    {"title": "ADORACIONES", "songs": [{"name": "Aquí está la presencia", "source": "Esteban Dutra", "lead": "Cecia - Luz", "note": ""}]},
    {"title": "DIEZMOS Y OFRENDAS", "songs": [{"name": "Doy gracias", "source": "Cfa Music", "lead": "Rubén", "note": ""}]},
    {"title": "FINAL", "songs": [{"name": "A conversar", "source": "", "lead": "", "note": ""}]}
  ]
}'::jsonb, now()),

('2026-12-06', '{
  "roles": [
    {"name": "Teclado", "person": "Track"},
    {"name": "Guitarra Eléctrica", "person": "Track"},
    {"name": "Guitarra Acústica", "person": "Rubén"},
    {"name": "Batería", "person": "Track"},
    {"name": "Bajo", "person": "Isaac"},
    {"name": "Multimedia", "person": "Yoel"},
    {"name": "Redes", "person": "Equipo Creativo"},
    {"name": "Sonido", "person": "Santiago"}
  ],
  "voces": ["Rubén", "Cecia", "Luz"],
  "sections": [
    {"title": "INICIO", "songs": [{"name": "Gozo del Señor", "source": "Cfa Music", "lead": "Cecia", "note": ""}]},
    {"title": "ALABANZAS", "songs": [
      {"name": "Cristo basta", "source": "Marco Barrientos", "lead": "Rubén", "note": ""},
      {"name": "Nada me separa", "source": "Elevation Worship", "lead": "Luz", "note": ""}
    ]},
    {"title": "ADORACIONES", "songs": [{"name": "Santo Espíritu", "source": "Casa de alabanza", "lead": "Cecia - Rubén", "note": ""}]},
    {"title": "DIEZMOS Y OFRENDAS", "songs": [{"name": "Mi ofrenda", "source": "Cfa Music", "lead": "Luz", "note": ""}]},
    {"title": "FINAL", "songs": [{"name": "A conversar", "source": "", "lead": "", "note": ""}]}
  ]
}'::jsonb, now()),

('2026-12-13', '{
  "roles": [
    {"name": "Teclado", "person": "Track"},
    {"name": "Guitarra Eléctrica", "person": "Track"},
    {"name": "Guitarra Acústica", "person": "Rubén"},
    {"name": "Batería", "person": "Track"},
    {"name": "Bajo", "person": "Isaac"},
    {"name": "Multimedia", "person": "Yoel"},
    {"name": "Redes", "person": "Equipo Creativo"},
    {"name": "Sonido", "person": "Santiago"}
  ],
  "voces": ["Cecia", "Rubén", "Giuli"],
  "sections": [
    {"title": "INICIO", "songs": [{"name": "Aleluya", "source": "Cfa Music", "lead": "Cecia", "note": ""}]},
    {"title": "ALABANZAS", "songs": [
      {"name": "Hosanna", "source": "Hillsong", "lead": "Rubén", "note": ""},
      {"name": "Rey de gloria", "source": "Passion", "lead": "Giuli", "note": ""},
      {"name": "Digno es el Señor", "source": "Hillsong", "lead": "Rubén", "note": ""}
    ]},
    {"title": "ADORACIONES", "songs": [{"name": "Espíritu Santo ven", "source": "Toma tu lugar", "lead": "Cecia - Rubén", "note": ""}]},
    {"title": "DIEZMOS Y OFRENDAS", "songs": [{"name": "Tu fidelidad", "source": "Marcos Witt", "lead": "Rubén", "note": ""}]},
    {"title": "FINAL", "songs": [{"name": "A conversar", "source": "", "lead": "Cecia", "note": ""}]}
  ]
}'::jsonb, now()),

('2026-12-20', '{
  "roles": [
    {"name": "Teclado", "person": "Track"},
    {"name": "Guitarra Eléctrica", "person": "Track"},
    {"name": "Guitarra Acústica", "person": "Rubén"},
    {"name": "Batería", "person": "Track"},
    {"name": "Bajo", "person": "Isaac"},
    {"name": "Multimedia", "person": "Yoel"},
    {"name": "Redes", "person": "Equipo Creativo"},
    {"name": "Sonido", "person": "Santiago"}
  ],
  "voces": ["Heidy", "Cecia", "Rubén", "Gustavo"],
  "sections": [
    {"title": "INICIO", "songs": [{"name": "Navidad es Jesús", "source": "Cfa Music", "lead": "Heidy", "note": ""}]},
    {"title": "ALABANZAS", "songs": [
      {"name": "Ángeles cantando están", "source": "Tradicional", "lead": "Cecia", "note": ""},
      {"name": "El Salvador nació", "source": "Cfa Music", "lead": "Rubén", "note": ""}
    ]},
    {"title": "ADORACIONES", "songs": [{"name": "Noche de paz", "source": "Villancico", "lead": "Gustavo - Heidy", "note": ""}]},
    {"title": "DIEZMOS Y OFRENDAS", "songs": [{"name": "Doy gracias", "source": "Cfa Music", "lead": "Rubén", "note": ""}]},
    {"title": "FINAL", "songs": [{"name": "Felicitaciones", "source": "", "lead": "Todo el equipo", "note": ""}]}
  ]
}'::jsonb, now()),

('2026-12-27', '{
  "roles": [
    {"name": "Teclado", "person": "Track"},
    {"name": "Guitarra Eléctrica", "person": "Track"},
    {"name": "Guitarra Acústica", "person": "Rubén"},
    {"name": "Batería", "person": "Track"},
    {"name": "Bajo", "person": "Isaac"},
    {"name": "Multimedia", "person": "Yoel"},
    {"name": "Redes", "person": "Equipo Creativo"},
    {"name": "Sonido", "person": "Santiago"}
  ],
  "voces": ["Rubén", "Cecia", "Luz"],
  "sections": [
    {"title": "INICIO", "songs": [{"name": "Cuan grande es Él", "source": "Tradicional", "lead": "Rubén", "note": ""}]},
    {"title": "ALABANZAS", "songs": [
      {"name": "Temprano yo te buscaré", "source": "Marcos Witt", "lead": "Cecia", "note": ""},
      {"name": "Poderoso Dios", "source": "Miel San Marcos", "lead": "Luz", "note": ""
    ]},
    {"title": "ADORACIONES", "songs": [{"name": "Tú eres mi refugio", "source": "Cfa Music", "lead": "Rubén - Luz", "note": ""}]},
    {"title": "DIEZMOS Y OFRENDAS", "songs": [{"name": "Ofrenda de amor", "source": "Cfa Music", "lead": "Cecia", "note": ""}]},
    {"title": "FINAL", "songs": [{"name": "A conversar", "source": "", "lead": "", "note": ""}]}
  ]
}'::jsonb, now())

ON CONFLICT (service_date) DO UPDATE
SET content = EXCLUDED.content, updated_at = now();
