/* ═══════════════════════════════════════════════
   CFA Músicas · Datos de ejemplo (seed)
   ═══════════════════════════════════════════════ */

const CFA_SEED = {
  version: 1,
  settings: {
    church: "CFA ARTES CAACUPÉ",
    adminPassword: "cfa2026",
    defaultRoles: [
      { name: "Teclado", person: "" },
      { name: "Guitarra Eléctrica", person: "" },
      { name: "Guitarra Acústica", person: "" },
      { name: "Batería", person: "" },
      { name: "Bajo", person: "" },
      { name: "Multimedia", person: "" },
      { name: "Redes", person: "" },
      { name: "Sonido", person: "" }
    ],
    defaultVoces: ["", "", ""],
    defaultSections: [
      { title: "INICIO", songs: [] },
      { title: "ALABANZAS", songs: [] },
      { title: "ADORACIONES", songs: [] },
      { title: "DIEZMOS Y OFRENDAS", songs: [] },
      { title: "FINAL", songs: [] }
    ]
  },
  services: {
    // Ejemplo exacto de la planilla cargada por el usuario
    "2026-11-08": {
      roles: [
        { name: "Teclado", person: "Track" },
        { name: "Guitarra Eléctrica", person: "Track" },
        { name: "Guitarra Acústica", person: "Rubén" },
        { name: "Batería", person: "Track" },
        { name: "Bajo", person: "Isaac" },
        { name: "Multimedia", person: "Yoel" },
        { name: "Redes", person: "Equipo Creativo" },
        { name: "Sonido", person: "Santiago" }
      ],
      voces: ["Rubén", "Cecia", "Luz"],
      sections: [
        {
          title: "INICIO",
          songs: [{ name: "Júbilo", source: "MSM", lead: "Rubén", note: "" }]
        },
        {
          title: "ALABANZAS",
          songs: [
            { name: "En ti", source: "Cfa Music", lead: "Cecia", note: "" },
            { name: "Hoy Danzo", source: "Cfa Music", lead: "Rubén", note: "" },
            { name: "No has perdido", source: "Elevation Worship", lead: "Cecia - Rubén", note: "" }
          ]
        },
        {
          title: "ADORACIONES",
          songs: [
            { name: "Como no voy a creer?", source: "Cristine D'Clario", lead: "Luz - Rubén", note: "" }
          ]
        },
        {
          title: "DIEZMOS Y OFRENDAS",
          songs: [{ name: "Celebraremos", source: "Cfa Music", lead: "Luz", note: "" }]
        },
        {
          title: "FINAL",
          songs: [{ name: "A conversar", source: "", lead: "", note: "" }]
        }
      ]
    },
    "2026-11-14": {
      roles: [
        { name: "Teclado", person: "Track" },
        { name: "Guitarra Eléctrica", person: "Track" },
        { name: "Guitarra Acústica", person: "Rubén" },
        { name: "Batería", person: "Track" },
        { name: "Bajo", person: "Isaac" },
        { name: "Multimedia", person: "Yoel" },
        { name: "Redes", person: "Equipo Creativo" },
        { name: "Sonido", person: "Santiago" }
      ],
      voces: ["Rubén", "Cecia", "Luz"],
      sections: [
        { title: "INICIO", songs: [{ name: "Alegría", source: "Cfa Music", lead: "Cecia", note: "" }] },
        {
          title: "ALABANZAS",
          songs: [
            { name: "Bendeciré", source: "Danilo Montero", lead: "Rubén", note: "" },
            { name: "Corre", source: "Cfa Music", lead: "Luz", note: "" }
          ]
        },
        {
          title: "ADORACIONES",
          songs: [
            { name: "Cuán grande es Él", source: "Chris Tomlin", lead: "Cecia - Rubén", note: "" },
            { name: "Tu gracia me basta", source: "Marcos Witt", lead: "Luz", note: "" }
          ]
        },
        { title: "DIEZMOS Y OFRENDAS", songs: [{ name: "Ofrenda de alabanza", source: "Cfa Music", lead: "Rubén", note: "" }] },
        { title: "FINAL", songs: [{ name: "Bendición", source: "", lead: "Todo el equipo", note: "" }] }
      ]
    },
    "2026-11-22": {
      roles: [
        { name: "Teclado", person: "Track" },
        { name: "Guitarra Eléctrica", person: "Track" },
        { name: "Guitarra Acústica", person: "Rubén" },
        { name: "Batería", person: "Track" },
        { name: "Bajo", person: "Isaac" },
        { name: "Multimedia", person: "Yoel" },
        { name: "Redes", person: "Equipo Creativo" },
        { name: "Sonido", person: "Santiago" }
      ],
      voces: ["Rubén", "Cecia", "Luz"],
      sections: [
        { title: "INICIO", songs: [{ name: "Júbilo", source: "MSM", lead: "Rubén", note: "" }] },
        {
          title: "ALABANZAS",
          songs: [
            { name: "En ti", source: "Cfa Music", lead: "Cecia", note: "" },
            { name: "Hoy Danzo", source: "Cfa Music", lead: "Rubén", note: "" },
            { name: "No has perdido", source: "Elevation Worship", lead: "Cecia - Rubén", note: "" }
          ]
        },
        {
          title: "ADORACIONES",
          songs: [{ name: "Como no voy a creer?", source: "Cristine D'Clario", lead: "Luz - Rubén", note: "" }]
        },
        { title: "DIEZMOS Y OFRENDAS", songs: [{ name: "Celebraremos", source: "Cfa Music", lead: "Luz", note: "" }] },
        { title: "FINAL", songs: [{ name: "A conversar", source: "", lead: "", note: "" }] }
      ]
    },
    "2026-11-28": {
      roles: [
        { name: "Teclado", person: "Track" },
        { name: "Guitarra Eléctrica", person: "Track" },
        { name: "Guitarra Acústica", person: "Rubén" },
        { name: "Batería", person: "Track" },
        { name: "Bajo", person: "Isaac" },
        { name: "Multimedia", person: "Yoel" },
        { name: "Redes", person: "Equipo Creativo" },
        { name: "Sonido", person: "Santiago" }
      ],
      voces: ["Cecia", "Luz"],
      sections: [
        { title: "INICIO", songs: [{ name: "Casa de alabanza", source: "Cfa Music", lead: "Luz", note: "" }] },
        {
          title: "ALABANZAS",
          songs: [
            { name: "Tu amor no se acaba", source: "Miel San Marcos", lead: "Cecia", note: "" },
            { name: "Fiel", source: "Cfa Music", lead: "Rubén", note: "" }
          ]
        },
        {
          title: "ADORACIONES",
          songs: [
            { name: "Aquí está la presencia", source: "Esteban Dutra", lead: "Cecia - Luz", note: "" }
          ]
        },
        { title: "DIEZMOS Y OFRENDAS", songs: [{ name: "Doy gracias", source: "Cfa Music", lead: "Rubén", note: "" }] },
        { title: "FINAL", songs: [{ name: "A conversar", source: "", lead: "", note: "" }] }
      ]
    },
    "2026-12-06": {
      roles: [
        { name: "Teclado", person: "Track" },
        { name: "Guitarra Eléctrica", person: "Track" },
        { name: "Guitarra Acústica", person: "Rubén" },
        { name: "Batería", person: "Track" },
        { name: "Bajo", person: "Isaac" },
        { name: "Multimedia", person: "Yoel" },
        { name: "Redes", person: "Equipo Creativo" },
        { name: "Sonido", person: "Santiago" }
      ],
      voces: ["Rubén", "Cecia", "Luz"],
      sections: [
        { title: "INICIO", songs: [{ name: "Gozo del Señor", source: "Cfa Music", lead: "Cecia", note: "" }] },
        {
          title: "ALABANZAS",
          songs: [
            { name: "Cristo basta", source: "Marco Barrientos", lead: "Rubén", note: "" },
            { name: "Nada me separa", source: "Elevation Worship", lead: "Luz", note: "" }
          ]
        },
        {
          title: "ADORACIONES",
          songs: [{ name: "Santo Espíritu", source: "Casa de alabanza", lead: "Cecia - Rubén", note: "" }]
        },
        { title: "DIEZMOS Y OFRENDAS", songs: [{ name: "Mi ofrenda", source: "Cfa Music", lead: "Luz", note: "" }] },
        { title: "FINAL", songs: [{ name: "A conversar", source: "", lead: "", note: "" }] }
      ]
    }
  }
};
