# AnbaLakay : essai de retrait, sans paiement
Cette branche part de la prévisualisation isolée. Ne pas la fusionner vers la production.
Appliquer `supabase-retrait-pilote.sql` **uniquement** à la base de test déjà initialisée, puis ouvrir l’aperçu. Si aucune URL ni clé publique ne sont configurées dans Vercel, le navigateur du Preview utilise uniquement le projet AnbaLakay Sandbox. Rien n’est activé en Production. Le retrait ne nécessite ni Tranzak ni Google ; les routes de paiement restent bloquées sans leur configuration serveur de test.

## Essai à faire avec trois comptes de test
1. **Gestion :** associer un compte Entreprise actif, publier un article d’impression fictif, puis garder l’article et l’imprimerie sous la main.
2. **Client :** demander un devis pour l’article en sélectionnant **Retrait chez le partenaire**, sans utiliser de vrais nom, téléphone ni visuel. Vérifier que la demande figure dans l’espace client.
3. **Gestion :** enregistrer le prix total en HTG. **Client :** ouvrir l’espace client, accepter le devis et vérifier qu’une seule commande apparaît, non payée.
4. **Gestion :** vérifier l’imprimerie attribuée, confirmer le point de retrait et passer la commande à **En préparation**. **Entreprise :** elle voit la commande, mais seule Gestion change son statut. Une autre imprimerie ne doit pas la voir.
5. **Gestion :** passer à **Prêt au retrait**. Actualiser l’espace client : il doit voir l’adresse et le message « Votre commande est prête à être retirée ». Après une remise fictive, passer à **Remis**. Vérifier que le paiement reste **non payé**.
6. Pour vérifier le garde-fou, recommencer avec une autre commande fictive. Essayer de passer à **Prêt** sans adresse puis de passer directement à **Remis** : Gestion doit bloquer les deux. Changer d’imprimerie avant que la commande soit prête efface l’ancienne adresse.

## Tests locaux
- `node tests/mvp-db.cjs` avec PGlite : droits, adressage et ordre des statuts sous Postgres provisoire.
- `node tests/pickup-browser.cjs` avec Playwright et Chromium, éventuellement `CHROMIUM_PATH` : devis saisi dans l’interface, Gestion, client, partenaire et partenaire non assigné à 390 px. Auth et données sont simulées ; aucun appel externe.
- `node tests/mvp-browser.cjs` : régressions catalogue et branchement Google simulé.
- `node test-sandbox-isolation.cjs && node test-transactions.cjs && node test-checkout-sandbox.cjs && node test-reconcile-sandbox.cjs` : isolation et paiements fictifs.

Avant une première commande commerciale : confirmer prix, minimum, délai et adresse avec une imprimerie réelle. Ne marquez pas une remise ou une simulation comme un encaissement.
