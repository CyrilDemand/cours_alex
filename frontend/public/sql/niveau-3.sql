-- Niveau 3 : « La grande marketplace »
-- Une plateforme de vente en ligne avec des millions de clients et de commandes.
-- Le volume est SIMULÉ : chaque table contient un échantillon (quelques milliers de lignes),
-- mais l'entraînement fait comme si elle contenait le nombre de lignes affiché.
-- Une requête qui doit lire une grosse table en entier (pas d'index utilisable) est donc
-- considérée comme trop lente et annulée, comme sur un vrai serveur.

CREATE TABLE categorie (
  id        INTEGER PRIMARY KEY,
  nom       VARCHAR(50) NOT NULL UNIQUE,
  parent_id INTEGER REFERENCES categorie(id)
);

CREATE TABLE vendeur (
  id             INTEGER PRIMARY KEY,
  nom            VARCHAR(100) NOT NULL,
  pays           VARCHAR(50)  NOT NULL,
  date_ouverture DATE         NOT NULL
);

CREATE TABLE client (
  id               INTEGER PRIMARY KEY,
  nom              VARCHAR(50)  NOT NULL,
  prenom           VARCHAR(50)  NOT NULL,
  email            VARCHAR(100) NOT NULL UNIQUE,
  ville            VARCHAR(50)  NOT NULL,
  date_inscription DATE         NOT NULL
);

CREATE TABLE produit (
  id           INTEGER PRIMARY KEY,
  nom          VARCHAR(100) NOT NULL,
  prix         DECIMAL(8,2) NOT NULL,
  categorie_id INTEGER      NOT NULL REFERENCES categorie(id),
  vendeur_id   INTEGER      NOT NULL REFERENCES vendeur(id)
);

CREATE TABLE commande (
  id            INTEGER PRIMARY KEY,
  date_commande DATE        NOT NULL,
  statut        VARCHAR(20) NOT NULL,
  montant       DECIMAL(10,2) NOT NULL,
  client_id     INTEGER     NOT NULL REFERENCES client(id)
);

CREATE TABLE ligne_commande (
  commande_id   INTEGER      NOT NULL REFERENCES commande(id),
  produit_id    INTEGER      NOT NULL REFERENCES produit(id),
  quantite      INTEGER      NOT NULL,
  prix_unitaire DECIMAL(8,2) NOT NULL,
  PRIMARY KEY (commande_id, produit_id)
);

CREATE TABLE avis (
  id         INTEGER PRIMARY KEY,
  note       INTEGER NOT NULL CHECK (note BETWEEN 1 AND 5),
  date_avis  DATE    NOT NULL,
  produit_id INTEGER NOT NULL REFERENCES produit(id),
  client_id  INTEGER NOT NULL REFERENCES client(id)
);

-- Les index existants. Certaines colonnes n'en ont volontairement PAS
-- (client.ville, commande.statut, ligne_commande.produit_id, avis.client_id…).
CREATE INDEX idx_produit_categorie ON produit (categorie_id);
CREATE INDEX idx_produit_vendeur ON produit (vendeur_id);
CREATE INDEX idx_commande_client ON commande (client_id);
CREATE INDEX idx_commande_date ON commande (date_commande);
CREATE INDEX idx_avis_produit ON avis (produit_id);

-- Listes de mots servant à fabriquer des noms (supprimées à la fin).
CREATE TEMP TABLE w_prenom (k INTEGER PRIMARY KEY, v TEXT);
INSERT INTO w_prenom (v) VALUES ('Léa'),('Hugo'),('Chloé'),('Nathan'),('Inès'),('Lucas'),('Manon'),
  ('Jules'),('Camille'),('Louis'),('Sarah'),('Adam'),('Emma'),('Noah'),('Jade'),('Tom'),('Zoé'),
  ('Yanis'),('Alice'),('Rayan'),('Lina'),('Gabriel'),('Rose'),('Arthur'),('Mila'),('Malo');
CREATE TEMP TABLE w_nom (k INTEGER PRIMARY KEY, v TEXT);
INSERT INTO w_nom (v) VALUES ('Martin'),('Bernard'),('Dubois'),('Thomas'),('Robert'),('Petit'),
  ('Durand'),('Leroy'),('Moreau'),('Simon'),('Laurent'),('Lefebvre'),('Michel'),('Garcia'),
  ('David'),('Bertrand'),('Roux'),('Vincent'),('Fournier'),('Morel'),('Girard'),('Mercier'),
  ('Blanc'),('Guerin'),('Boyer'),('Garnier'),('Chevalier'),('Francois'),('Legrand'),('Gauthier');
CREATE TEMP TABLE w_ville (k INTEGER PRIMARY KEY, v TEXT);
INSERT INTO w_ville (v) VALUES ('Paris'),('Lyon'),('Marseille'),('Lille'),('Toulouse'),('Nantes'),
  ('Bordeaux'),('Strasbourg'),('Nice'),('Rennes'),('Montpellier'),('Grenoble'),('Dijon'),
  ('Angers'),('Reims'),('Le Havre'),('Brest'),('Tours'),('Limoges'),('Amiens');
CREATE TEMP TABLE w_pays (k INTEGER PRIMARY KEY, v TEXT);
INSERT INTO w_pays (v) VALUES ('France'),('Belgique'),('Allemagne'),('Espagne'),('Italie'),
  ('Chine'),('Portugal'),('Pays-Bas');
CREATE TEMP TABLE w_mot (k INTEGER PRIMARY KEY, v TEXT);
INSERT INTO w_mot (v) VALUES ('Lumière'),('Horizon'),('Atlas'),('Boréal'),('Cobalt'),('Delta'),
  ('Écume'),('Granit'),('Nova'),('Opale'),('Pivot'),('Quartz'),('Sirius'),('Trèfle'),
  ('Vertigo'),('Zénith'),('Azur'),('Bambou'),('Cèdre'),('Dune');

-- 10 grandes catégories, chacune découpée en 4 sous-catégories.
INSERT INTO categorie (id, nom, parent_id) VALUES
  (1, 'High-tech', NULL), (2, 'Maison', NULL), (3, 'Mode', NULL), (4, 'Sport', NULL),
  (5, 'Jardin', NULL), (6, 'Jouets', NULL), (7, 'Livres', NULL), (8, 'Beauté', NULL),
  (9, 'Auto', NULL), (10, 'Animalerie', NULL);
CREATE TEMP TABLE w_sous (k INTEGER PRIMARY KEY, v TEXT);
INSERT INTO w_sous (v) VALUES ('Accessoires'),('Essentiels'),('Premium'),('Occasion');
INSERT INTO categorie (id, nom, parent_id)
SELECT 10 + (c.id - 1) * 4 + s.k, c.nom || ' – ' || s.v, c.id
FROM categorie c, w_sous s
WHERE c.parent_id IS NULL;

-- 500 vendeurs.
INSERT INTO vendeur (id, nom, pays, date_ouverture)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 500)
SELECT
  i,
  (SELECT v FROM w_mot WHERE w_mot.k = 1 + (i * 7) % 20) || ' Shop ' || i,
  (SELECT v FROM w_pays WHERE w_pays.k = 1 + (i * i) % 8),
  date('2015-01-01', '+' || ((i * 131) % 3800) || ' days')
FROM n;

-- 20 000 clients.
INSERT INTO client (id, nom, prenom, email, ville, date_inscription)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 20000),
  p AS (
    SELECT i,
      (SELECT v FROM w_nom WHERE w_nom.k = 1 + (i * 13) % 30) AS nom,
      (SELECT v FROM w_prenom WHERE w_prenom.k = 1 + (i * 7) % 26) AS prenom
    FROM n
  )
SELECT
  i, nom, prenom,
  lower(prenom || '.' || nom || '.' || i || '@exemple.fr'),
  (SELECT v FROM w_ville WHERE w_ville.k = 1 + (i * i + i / 7) % 20),
  date('2018-01-01', '+' || ((i * 2654435761) % 2900) || ' days')
FROM p;

-- 5 000 produits.
INSERT INTO produit (id, nom, prix, categorie_id, vendeur_id)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 5000)
SELECT
  i,
  (SELECT nom FROM categorie WHERE id = 1 + (i - 1) % 10) || ' '
    || (SELECT v FROM w_mot WHERE w_mot.k = 1 + (i * 11) % 20) || ' ' || i,
  round(5 + ((i * 7919) % 49500) / 100.0, 2),
  11 + ((i - 1) % 10) * 4 + (i * 3) % 4,
  1 + (i * 37) % 500
FROM n;

-- 60 000 commandes du 01/01/2023 au 30/11/2025 (montant calculé plus bas).
INSERT INTO commande (id, date_commande, statut, montant, client_id)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 60000)
SELECT
  i,
  date('2023-01-01', '+' || ((i * 1064) / 60000) || ' days'),
  CASE
    WHEN i > 59000 THEN 'en cours'
    WHEN i > 58000 THEN 'expédiée'
    WHEN (i * 31) % 40 = 0 THEN 'annulée'
    WHEN (i * 17) % 60 = 0 THEN 'remboursée'
    ELSE 'livrée'
  END,
  0,
  1 + (i * 48271) % 20000
FROM n;

-- 1 à 4 lignes par commande (environ 150 000 lignes).
INSERT INTO ligne_commande (commande_id, produit_id, quantite, prix_unitaire)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 60000),
  k(j) AS (VALUES (0), (1), (2), (3))
SELECT
  i,
  1 + (i * 7 + j * 1237) % 5000,
  1 + (i + j) % 3,
  (SELECT prix FROM produit WHERE id = 1 + (i * 7 + j * 1237) % 5000)
FROM n JOIN k ON j <= (i * 13) % 4;

UPDATE commande SET montant = (
  SELECT round(sum(quantite * prix_unitaire), 2) FROM ligne_commande WHERE commande_id = commande.id
);

-- 20 000 avis.
INSERT INTO avis (id, note, date_avis, produit_id, client_id)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 20000)
SELECT
  i,
  CASE WHEN (i * 7) % 10 < 5 THEN 5 WHEN (i * 7) % 10 < 8 THEN 4 ELSE 1 + (i / 10) % 3 END,
  date('2023-02-01', '+' || ((i * 1030) / 20000) || ' days'),
  1 + (i * 97) % 5000,
  1 + (i * 7) % 20000
FROM n;

DROP TABLE w_prenom;
DROP TABLE w_nom;
DROP TABLE w_ville;
DROP TABLE w_pays;
DROP TABLE w_mot;
DROP TABLE w_sous;
