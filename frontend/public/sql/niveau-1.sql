-- Niveau 1 : « La petite boutique »
-- Une boutique en ligne : 8 clients, 4 catégories, 12 produits, 12 commandes.
-- C'est aussi la base utilisée dans les exemples du cours Bases de données.

CREATE TABLE client (
  id               INTEGER PRIMARY KEY,
  nom              VARCHAR(50)  NOT NULL,
  prenom           VARCHAR(50)  NOT NULL,
  email            VARCHAR(100) NOT NULL UNIQUE,
  ville            VARCHAR(50),
  date_inscription DATE         NOT NULL
);

CREATE TABLE categorie (
  id  INTEGER PRIMARY KEY,
  nom VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE produit (
  id           INTEGER PRIMARY KEY,
  nom          VARCHAR(100) NOT NULL,
  prix         DECIMAL(8,2) NOT NULL CHECK (prix >= 0),
  stock        INTEGER      NOT NULL DEFAULT 0,
  categorie_id INTEGER      NOT NULL REFERENCES categorie(id)
);

CREATE TABLE commande (
  id            INTEGER PRIMARY KEY,
  date_commande DATE        NOT NULL,
  statut        VARCHAR(20) NOT NULL DEFAULT 'en cours',
  client_id     INTEGER     NOT NULL REFERENCES client(id)
);

CREATE TABLE ligne_commande (
  commande_id   INTEGER      NOT NULL REFERENCES commande(id),
  produit_id    INTEGER      NOT NULL REFERENCES produit(id),
  quantite      INTEGER      NOT NULL CHECK (quantite > 0),
  prix_unitaire DECIMAL(8,2) NOT NULL,
  PRIMARY KEY (commande_id, produit_id)
);

INSERT INTO client (id, nom, prenom, email, ville, date_inscription) VALUES
  (1, 'Martin',  'Léa',    'lea.martin@mail.fr',    'Lyon',      '2025-01-12'),
  (2, 'Bernard', 'Hugo',   'hugo.bernard@mail.fr',  'Paris',     '2025-02-03'),
  (3, 'Dubois',  'Chloé',  'chloe.dubois@mail.fr',  'Lyon',      '2025-03-21'),
  (4, 'Thomas',  'Nathan', 'nathan.thomas@mail.fr', 'Marseille', '2025-04-08'),
  (5, 'Robert',  'Inès',   'ines.robert@mail.fr',   'Paris',     '2025-05-30'),
  (6, 'Petit',   'Lucas',  'lucas.petit@mail.fr',   'Lille',     '2025-06-14'),
  (7, 'Durand',  'Manon',  'manon.durand@mail.fr',  NULL,        '2025-09-02'),
  (8, 'Leroy',   'Jules',  'jules.leroy@mail.fr',   'Toulouse',  '2025-10-19');

INSERT INTO categorie (id, nom) VALUES
  (1, 'Informatique'),
  (2, 'Livres'),
  (3, 'Jeux vidéo'),
  (4, 'Musique');

INSERT INTO produit (id, nom, prix, stock, categorie_id) VALUES
  (1,  'Clavier mécanique', 79.90,  15, 1),
  (2,  'Souris sans fil',   24.90,  40, 1),
  (3,  'Écran 27 pouces',   249.00,  8, 1),
  (4,  'Clé USB 64 Go',     12.50, 100, 1),
  (5,  'Casque audio',      59.00,   0, 1),
  (6,  'Le Petit Prince',    7.50,  30, 2),
  (7,  'Apprendre SQL',     32.00,  12, 2),
  (8,  'Clean Code',        38.90,   5, 2),
  (9,  'Dune',              11.90,  22, 2),
  (10, 'Pixel Quest',       49.99,  25, 3),
  (11, 'Galaxy Racer',      39.99,   0, 3),
  (12, 'Mystère au manoir', 29.99,   7, 3);

INSERT INTO commande (id, date_commande, statut, client_id) VALUES
  (1,  '2025-09-03', 'livrée',   1),
  (2,  '2025-09-10', 'livrée',   2),
  (3,  '2025-09-15', 'livrée',   1),
  (4,  '2025-10-02', 'livrée',   3),
  (5,  '2025-10-05', 'annulée',  4),
  (6,  '2025-10-20', 'livrée',   5),
  (7,  '2025-11-02', 'expédiée', 2),
  (8,  '2025-11-08', 'expédiée', 6),
  (9,  '2025-11-15', 'en cours', 1),
  (10, '2025-11-20', 'en cours', 7),
  (11, '2025-11-22', 'en cours', 3),
  (12, '2025-11-25', 'en cours', 5);

INSERT INTO ligne_commande (commande_id, produit_id, quantite, prix_unitaire) VALUES
  (1,  1,  1, 79.90),
  (1,  2,  1, 24.90),
  (2,  6,  2, 7.50),
  (2,  9,  1, 11.90),
  (3,  3,  1, 249.00),
  (4,  10, 1, 49.99),
  (4,  12, 1, 29.99),
  (4,  4,  2, 12.50),
  (5,  12, 1, 29.99),
  (6,  7,  1, 32.00),
  (6,  8,  1, 38.90),
  (7,  2,  2, 24.90),
  (7,  4,  3, 12.50),
  (8,  10, 1, 49.99),
  (9,  5,  1, 59.00),
  (9,  6,  1, 7.50),
  (10, 8,  1, 38.90),
  (10, 9,  2, 11.90),
  (11, 1,  1, 79.90),
  (12, 3,  1, 249.00),
  (12, 2,  1, 24.90);
