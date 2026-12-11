# AnbaLakay — pilote et intégrations à valider

La branche ne change aucun compte, paiement ni déploiement de production. Garder les deux migrations et les changements d’interface ensemble lors du déploiement en staging. L’ancienne application cliente utilise une fonction d’acceptation révoquée par la deuxième migration ; ne pas déployer les migrations seules sur la version en ligne.

## État de départ vérifié sur `main` (0476633)

- Catalogue, inscription par mot de passe/e-mail, rôle partenaire, outil visuel de gobelet et dépôt de devis présents.
- Modèle d’offre Impression/Nourriture/Pâtisserie codé en dur ; zones et taux de livraison configurables dans Gestion.
- Les simulations Tranzak sont persistées dans `anbalakay_checkout_tests` / `anbalakay_test_payments`. Le webhook existant accuse réception : il ne crédite pas une commande réelle.
- Gestion conserve la main sur attribution, progression et livraison. Aucun calcul d’itinéraire ni service de livraison externe n’est connecté.

## Ordre de vérification en staging

1. Après les scripts existants de secteurs et tarifs, appliquer `supabase-secteurs-mvp.sql`, puis `supabase-commandes-mvp.sql`. Tester avec un client, Gestion, une imprimerie et une imprimerie non assignée.
2. Dans Gestion, **Catégories de services** : impression active ; création d’un secteur générique possible sans code, inactif par défaut. Nourriture et pâtisserie sont verrouillées et invisibles aux clients pour ce pilote. Les offres d’impression et le concepteur de gobelet restent inchangés.
3. Tester une offre réelle : normaliser les zones dans la fiche fournisseur et le taux actif ; une zone sans trajet valide ne doit produire aucun devis de livraison. Si un prix ou fournisseur change avant acceptation, le client doit confirmer une nouvelle révision. Une commande déjà acceptée pour livraison ne change pas de fournisseur : annuler selon le flux opérationnel et créer un nouveau devis à accepter.
4. Le devis accepté conserve les lignes de prix et le trajet en base. L’acceptation n’est pas un paiement. Pour une livraison standard, l’outbox privée peut recevoir un seul événement `delivery.requested` sur l’autorisation serveur, après commande payée et prête, avec le fournisseur actif du devis. Aucun événement pour le retrait ; aucun envoi au service partagé n’est déclenché.
5. Google : dans le projet Supabase **de test**, configurer le fournisseur Google et son ID/secret OAuth, configurer dans Google la vraie URL de callback de Supabase, puis ajouter l’URL de staging exacte `https://…/connexion.html` aux redirections Supabase. Le secret reste dans Supabase. Activer `ANBALAKAY_GOOGLE_OAUTH_ENABLED` uniquement sur un déploiement de test préparé. Vérifier compte neuf, compte existant et retour aux trois rôles. La branche laisse le bouton désactivé.

## Contrat outbox

Clé `source_app/source_order_id/event_type`, mode `platform_standard`, montant de livraison en centimes HTG, zones de départ et d’arrivée, version et révision de devis. Pas de coordonnées personnelles ni de coordonnées GPS publiques. `service_role` seul peut appeler `anbalakay_queue_dispatch(p_order)`. Le rôle doit être utilisé par un serveur autorisé ; ne jamais transmettre sa clé au navigateur. La livraison propre au prestataire et l’express ne sont pas exposés dans le pilote. Une future intégration devra consommer des événements non traités, gérer annulation/expiration et éviter les doubles affectations.

## Vérifications locales

- `node test-transactions.cjs && node test-checkout-sandbox.cjs && node test-reconcile-sandbox.cjs`
- `node tests/mvp-db.cjs` avec `@electric-sql/pglite` : migrations réelles appliquées à PostgreSQL jetable, comptes et montants fictifs.
- `node tests/mvp-browser.cjs` avec Playwright/Chromium, et `CHROMIUM_PATH` si nécessaire : interface testée sans backend réel.

Manquent avant mise en ligne : secrets/configuration Google et validation réelle des trois rôles ; partenaire réel, offre publiée et trajet confirmé ; fournisseur de paiement réellement opérationnel et mécanisme de rapprochement vérifié ; adaptateur de livraison et validation du cycle d’annulation.

## Prévisualisation Tranzak dédiée

Cette branche est **réservée au staging** : ne pas fusionner ni déployer en Production. Créer un projet Supabase de test distinct avec les migrations du guide. Les routes refusent le projet de production et le contexte Vercel Production avant toute requête externe. Sans configuration, le navigateur pointe vers un domaine non opérationnel et ne peut pas contacter la base réelle.

Dans les variables **Preview uniquement** de ce projet : `ANBALAKAY_SANDBOX_DB_URL`, `ANBALAKAY_SANDBOX_DB_PUBLISHABLE_KEY` (clé publique), `ANBALAKAY_SANDBOX_DB_SERVICE_ROLE_KEY` (JWT serveur de la base de test), `ANBALAKAY_TRANZAK_TEST_KEY` (clé test du site marchand **Anbalakay — Test**, jamais une clé d’un autre site), `ANBALAKAY_TRANZAK_TEST_WEBHOOK_SECRET` si une réception signée de test est voulue, et `ANBALAKAY_SANDBOX_GOOGLE=1` uniquement après configuration Google de test. Garder les secrets dans le gestionnaire de Vercel ; le point de configuration navigateur ne retourne que l’URL et la clé publique. L’environnement local de test nécessite `ANBALAKAY_LOCAL_SANDBOX=1` et n’est pas autorisé si Vercel annonce Production.

Ne modifier ni le webhook ni la clé du site marchand existant s’ils servent déjà un autre environnement. Le flux sandbox par interrogation serveur et rapprochement peut être testé sans webhook. Le webhook existant n’accuse que réception signée ; il ne marque jamais une commande payée et n’expédie rien.

Tests : `node test-sandbox-isolation.cjs` puis les trois suites existantes. Avant ouverture de l’aperçu à un testeur : vérifier le JS de configuration sur l’URL Preview, l’origine Supabase de test, l’erreur volontaire pour un utilisateur non autorisé, puis un devis et une tentative MonCash de test avec comptes fictifs. Aucun montant n’est réellement prélevé avec une clé test.
