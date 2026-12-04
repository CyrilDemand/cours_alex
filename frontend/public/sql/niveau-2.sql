-- Niveau 2 : « La PME de distribution »
-- Une entreprise qui vend du matériel à d'autres entreprises : services, employés (avec leur
-- manager), clients, fournisseurs, produits et quelques milliers de commandes.
-- Les données sont générées par des requêtes SQL (WITH RECURSIVE) : elles sont fictives mais
-- toujours identiques d'un chargement à l'autre.

CREATE TABLE departement (
  id    INTEGER PRIMARY KEY,
  nom   VARCHAR(50) NOT NULL UNIQUE,
  ville VARCHAR(50) NOT NULL
);

CREATE TABLE employe (
  id             INTEGER PRIMARY KEY,
  nom            VARCHAR(50)  NOT NULL,
  prenom         VARCHAR(50)  NOT NULL,
  poste          VARCHAR(50)  NOT NULL,
  salaire        DECIMAL(8,2) NOT NULL,
  date_embauche  DATE         NOT NULL,
  departement_id INTEGER      NOT NULL REFERENCES departement(id),
  manager_id     INTEGER      REFERENCES employe(id)
);

CREATE TABLE client (
  id            INTEGER PRIMARY KEY,
  raison_sociale VARCHAR(100) NOT NULL,
  ville         VARCHAR(50)  NOT NULL,
  pays          VARCHAR(50)  NOT NULL,
  date_creation DATE         NOT NULL
);

CREATE TABLE fournisseur (
  id   INTEGER PRIMARY KEY,
  nom  VARCHAR(100) NOT NULL,
  pays VARCHAR(50)  NOT NULL
);

CREATE TABLE categorie (
  id  INTEGER PRIMARY KEY,
  nom VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE produit (
  id             INTEGER PRIMARY KEY,
  nom            VARCHAR(100) NOT NULL,
  prix           DECIMAL(8,2) NOT NULL,
  stock          INTEGER      NOT NULL,
  categorie_id   INTEGER      NOT NULL REFERENCES categorie(id),
  fournisseur_id INTEGER      NOT NULL REFERENCES fournisseur(id)
);

CREATE TABLE commande (
  id            INTEGER PRIMARY KEY,
  date_commande DATE        NOT NULL,
  statut        VARCHAR(20) NOT NULL,
  client_id     INTEGER     NOT NULL REFERENCES client(id),
  employe_id    INTEGER     NOT NULL REFERENCES employe(id)
);

CREATE TABLE ligne_commande (
  commande_id   INTEGER      NOT NULL REFERENCES commande(id),
  produit_id    INTEGER      NOT NULL REFERENCES produit(id),
  quantite      INTEGER      NOT NULL,
  prix_unitaire DECIMAL(8,2) NOT NULL,
  PRIMARY KEY (commande_id, produit_id)
);

-- Listes de mots servant à fabriquer des noms (supprimées à la fin).
CREATE TEMP TABLE w_prenom (k INTEGER PRIMARY KEY, v TEXT);
INSERT INTO w_prenom (v) VALUES ('Léa'),('Hugo'),('Chloé'),('Nathan'),('Inès'),('Lucas'),('Manon'),
  ('Jules'),('Camille'),('Louis'),('Sarah'),('Adam'),('Emma'),('Noah'),('Jade'),('Tom'),('Zoé'),
  ('Yanis'),('Alice'),('Rayan');
CREATE TEMP TABLE w_nom (k INTEGER PRIMARY KEY, v TEXT);
INSERT INTO w_nom (v) VALUES ('Martin'),('Bernard'),('Dubois'),('Thomas'),('Robert'),('Petit'),
  ('Durand'),('Leroy'),('Moreau'),('Simon'),('Laurent'),('Lefebvre'),('Michel'),('Garcia'),
  ('David'),('Bertrand'),('Roux'),('Vincent'),('Fournier'),('Morel'),('Girard'),('Mercier');
CREATE TEMP TABLE w_ville (k INTEGER PRIMARY KEY, v TEXT, pays TEXT);
INSERT INTO w_ville (v, pays) VALUES ('Paris','France'),('Lyon','France'),('Marseille','France'),
  ('Lille','France'),('Toulouse','France'),('Nantes','France'),('Bordeaux','France'),
  ('Strasbourg','France'),('Bruxelles','Belgique'),('Liège','Belgique'),('Genève','Suisse'),
  ('Lausanne','Suisse'),('Montréal','Canada'),('Québec','Canada');
CREATE TEMP TABLE w_societe (k INTEGER PRIMARY KEY, v TEXT);
INSERT INTO w_societe (v) VALUES ('Atelier'),('Groupe'),('Bureau'),('Cabinet'),('Studio'),
  ('Maison'),('Société'),('Agence'),('Comptoir'),('Fabrique');
CREATE TEMP TABLE w_activite (k INTEGER PRIMARY KEY, v TEXT);
INSERT INTO w_activite (v) VALUES ('Lumière'),('Horizon'),('Atlas'),('Boréal'),('Cobalt'),
  ('Delta'),('Écume'),('Granit'),('Nova'),('Opale'),('Pivot'),('Quartz'),('Sirius'),('Trèfle'),
  ('Vertigo'),('Zénith');

INSERT INTO departement (id, nom, ville) VALUES
  (1, 'Direction', 'Paris'),
  (2, 'Ventes', 'Paris'),
  (3, 'Ventes Sud', 'Marseille'),
  (4, 'Logistique', 'Lyon'),
  (5, 'Comptabilité', 'Paris'),
  (6, 'Informatique', 'Lyon'),
  (7, 'Ressources humaines', 'Paris'),
  (8, 'Marketing', 'Lille');

-- 60 employés. Le n°1 dirige l'entreprise, les n°2 à 8 dirigent un service,
-- les autres ont pour manager le chef de leur service.
INSERT INTO employe (id, nom, prenom, poste, salaire, date_embauche, departement_id, manager_id)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 60)
SELECT
  i,
  (SELECT v FROM w_nom WHERE w_nom.k = 1 + (i * 7) % 22),
  (SELECT v FROM w_prenom WHERE w_prenom.k = 1 + (i * 3) % 20),
  CASE
    WHEN i = 1 THEN 'PDG'
    WHEN i <= 8 THEN 'Chef de service'
    WHEN (i * 5) % 8 + 1 IN (2, 3) THEN 'Commercial'
    WHEN (i * 5) % 8 + 1 = 6 THEN 'Développeur'
    ELSE 'Assistant'
  END,
  CASE
    WHEN i = 1 THEN 7200
    WHEN i <= 8 THEN 4200 + i * 100
    ELSE 2000 + (i * 137) % 1500
  END,
  date('2012-01-01', '+' || ((i * 211) % 4500) || ' days'),
  CASE WHEN i <= 8 THEN i ELSE (i * 5) % 8 + 1 END,
  CASE
    WHEN i = 1 THEN NULL
    WHEN i <= 8 THEN 1
    ELSE (i * 5) % 8 + 1
  END
FROM n;

-- 500 clients (des entreprises).
INSERT INTO client (id, raison_sociale, ville, pays, date_creation)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 500)
SELECT
  i,
  (SELECT v FROM w_societe WHERE w_societe.k = 1 + (i * 3) % 10) || ' '
    || (SELECT v FROM w_activite WHERE w_activite.k = 1 + (i * 7) % 16) || ' ' || i,
  (SELECT v FROM w_ville WHERE w_ville.k = 1 + (i * i) % 14),
  (SELECT pays FROM w_ville WHERE w_ville.k = 1 + (i * i) % 14),
  date('2019-01-01', '+' || ((i * 97) % 2000) || ' days')
FROM n;

INSERT INTO fournisseur (id, nom, pays) VALUES
  (1, 'TechDistrib', 'France'),
  (2, 'Bureau Plus', 'France'),
  (3, 'Nordic Supply', 'Suède'),
  (4, 'Iberia Import', 'Espagne'),
  (5, 'Rhein Handel', 'Allemagne'),
  (6, 'Alpes Matériel', 'Suisse'),
  (7, 'Pacific Parts', 'Japon'),
  (8, 'Maple Goods', 'Canada'),
  (9, 'Lusitania', 'Portugal'),
  (10, 'Benelux Pro', 'Belgique'),
  (11, 'Atlas Trading', 'Maroc'),
  (12, 'Danube Tech', 'Autriche');

INSERT INTO categorie (id, nom) VALUES
  (1, 'Ordinateurs'), (2, 'Écrans'), (3, 'Périphériques'), (4, 'Réseau'), (5, 'Stockage'),
  (6, 'Mobilier'), (7, 'Papeterie'), (8, 'Impression'), (9, 'Logiciels'), (10, 'Téléphonie');

-- 200 produits : un type de produit par catégorie + une gamme + un numéro de modèle.
CREATE TEMP TABLE w_type (k INTEGER PRIMARY KEY, v TEXT, prix INTEGER);
INSERT INTO w_type (k, v, prix) VALUES (1, 'Ordinateur portable', 900), (2, 'Écran', 220),
  (3, 'Clavier', 45), (4, 'Routeur', 130), (5, 'Disque SSD', 95), (6, 'Bureau', 310),
  (7, 'Ramette de papier', 6), (8, 'Imprimante', 260), (9, 'Licence', 120), (10, 'Téléphone IP', 85);
INSERT INTO produit (id, nom, prix, stock, categorie_id, fournisseur_id)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 200)
SELECT
  i,
  (SELECT v FROM w_type WHERE w_type.k = 1 + (i - 1) % 10) || ' '
    || (SELECT v FROM w_activite WHERE w_activite.k = 1 + (i * 5) % 16) || ' ' || (100 + i),
  round((SELECT prix FROM w_type WHERE w_type.k = 1 + (i - 1) % 10) * (0.7 + ((i * 37) % 60) / 100.0), 2),
  (i * 53) % 120,
  1 + (i - 1) % 10,
  1 + (i * 7) % 12
FROM n;

CREATE TEMP TABLE w_commercial AS
  SELECT row_number() OVER (ORDER BY id) AS k, id FROM employe WHERE poste = 'Commercial';

-- 3 000 commandes réparties sur 2024 et 2025, passées par les commerciaux.
INSERT INTO commande (id, date_commande, statut, client_id, employe_id)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 3000)
SELECT
  i,
  date('2024-01-01', '+' || ((i * 700) / 3000) || ' days'),
  CASE
    WHEN i > 2940 THEN 'en cours'
    WHEN i > 2880 THEN 'expédiée'
    WHEN (i * 13) % 50 = 0 THEN 'annulée'
    ELSE 'livrée'
  END,
  1 + (i * 7919) % 480,
  (SELECT id FROM w_commercial WHERE w_commercial.k = 1 + (i * 31) % (SELECT count(*) FROM w_commercial))
FROM n;

-- 1 à 4 lignes par commande.
INSERT INTO ligne_commande (commande_id, produit_id, quantite, prix_unitaire)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 3000),
  k(j) AS (VALUES (0), (1), (2), (3))
SELECT
  i,
  1 + (i * 17 + j * 53) % 200,
  1 + (i * 3 + j * 11) % 6,
  (SELECT prix FROM produit WHERE id = 1 + (i * 17 + j * 53) % 200)
FROM n JOIN k ON j <= (i * 7) % 4;

DROP TABLE w_prenom;
DROP TABLE w_nom;
DROP TABLE w_ville;
DROP TABLE w_societe;
DROP TABLE w_activite;
DROP TABLE w_type;
DROP TABLE w_commercial;
