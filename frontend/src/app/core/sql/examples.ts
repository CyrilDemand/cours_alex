/** Bases d'exemple de l'atelier. `url` : script servi depuis public/ ; sinon `sql` en ligne. */
export interface ExampleDb {
  id: string;
  title: string;
  description: string;
  sql?: string;
  url?: string;
}

const BIBLIOTHEQUE = `-- Une bibliothèque : des livres écrits par des auteurs, empruntés par des adhérents.
CREATE TABLE auteur (
  id     INTEGER PRIMARY KEY,
  nom    VARCHAR(50) NOT NULL,
  prenom VARCHAR(50)
);

CREATE TABLE livre (
  id     INTEGER PRIMARY KEY,
  titre  VARCHAR(100) NOT NULL,
  annee  INTEGER,
  isbn   VARCHAR(20) UNIQUE
);

-- Un livre peut avoir plusieurs auteurs, un auteur plusieurs livres : table de liaison.
CREATE TABLE ecrit (
  livre_id  INTEGER NOT NULL REFERENCES livre(id),
  auteur_id INTEGER NOT NULL REFERENCES auteur(id),
  PRIMARY KEY (livre_id, auteur_id)
);

CREATE TABLE adherent (
  id     INTEGER PRIMARY KEY,
  nom    VARCHAR(50) NOT NULL,
  email  VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE emprunt (
  id           INTEGER PRIMARY KEY,
  date_emprunt DATE NOT NULL,
  date_retour  DATE,
  livre_id     INTEGER NOT NULL REFERENCES livre(id),
  adherent_id  INTEGER NOT NULL REFERENCES adherent(id)
);

INSERT INTO auteur (id, nom, prenom) VALUES
  (1, 'Hugo', 'Victor'), (2, 'Goscinny', 'René'), (3, 'Uderzo', 'Albert'), (4, 'Vargas', 'Fred');
INSERT INTO livre (id, titre, annee, isbn) VALUES
  (1, 'Les Misérables', 1862, '978-2070409228'),
  (2, 'Astérix le Gaulois', 1961, '978-2012101333'),
  (3, 'Pars vite et reviens tard', 2001, '978-2290349427');
INSERT INTO ecrit (livre_id, auteur_id) VALUES (1, 1), (2, 2), (2, 3), (3, 4);
INSERT INTO adherent (id, nom, email) VALUES
  (1, 'Inès Martin', 'ines@example.org'), (2, 'Tom Petit', 'tom@example.org');
INSERT INTO emprunt (id, date_emprunt, date_retour, livre_id, adherent_id) VALUES
  (1, '2026-09-02', '2026-09-20', 2, 1),
  (2, '2026-10-11', NULL, 1, 2),
  (3, '2026-11-05', NULL, 3, 1);
`;

const ECOLE = `-- Une école : des étudiants inscrits à des cours, chaque cours a un enseignant responsable.
CREATE TABLE enseignant (
  id  INTEGER PRIMARY KEY,
  nom VARCHAR(50) NOT NULL
);

CREATE TABLE cours (
  code          VARCHAR(10) PRIMARY KEY,
  intitule      VARCHAR(100) NOT NULL,
  enseignant_id INTEGER REFERENCES enseignant(id)
);

CREATE TABLE etudiant (
  id     INTEGER PRIMARY KEY,
  nom    VARCHAR(50) NOT NULL,
  prenom VARCHAR(50) NOT NULL
);

-- Association n,n « inscription » qui porte une donnée : la note.
CREATE TABLE inscription (
  etudiant_id INTEGER     NOT NULL REFERENCES etudiant(id),
  cours_code  VARCHAR(10) NOT NULL REFERENCES cours(code),
  note        DECIMAL(4,2),
  PRIMARY KEY (etudiant_id, cours_code)
);

INSERT INTO enseignant (id, nom) VALUES (1, 'Mme Leroy'), (2, 'M. Garcia');
INSERT INTO cours (code, intitule, enseignant_id) VALUES
  ('R1.05', 'Bases de données', 1), ('R1.01', 'Développement', 2), ('R1.03', 'Architecture', NULL);
INSERT INTO etudiant (id, nom, prenom) VALUES (1, 'Durand', 'Léa'), (2, 'Moreau', 'Hugo');
INSERT INTO inscription (etudiant_id, cours_code, note) VALUES
  (1, 'R1.05', 15.5), (1, 'R1.01', 12), (2, 'R1.05', NULL);
`;

export const EXAMPLES: ExampleDb[] = [
  {
    id: 'bibliotheque',
    title: 'Bibliothèque',
    description: 'auteurs, livres, adhérents, emprunts (avec une table de liaison)',
    sql: BIBLIOTHEQUE,
  },
  {
    id: 'boutique',
    title: 'Petite boutique',
    description: 'la base des exemples du cours et du niveau 1 de l’entraînement',
    url: '/sql/niveau-1.sql',
  },
  {
    id: 'ecole',
    title: 'École',
    description: 'une association n,n qui porte une note',
    sql: ECOLE,
  },
];
