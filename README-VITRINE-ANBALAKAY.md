# AnbaLakay · administration de la vitrine

Candidat de revue, fondé sur la production fc0f65d, sans modification directe de Vercel, du domaine, de GitHub main ni de la base en ligne. Le patch conserve le panier, la navigation et les mentions du site introduits par cette révision. Aucun changement d'index.html.

Dans Gestion → Vitrine publique :
- remplacer la bannière avec JPG, PNG ou WebP de 5 Mo maximum et sa description accessible; rétablir la bannière par défaut sans perdre le reste;
- ajouter un service avec ordre d'affichage, masqué par défaut sauf activation explicite, puis l'activer/masquer; Impression reste le seul service actif au départ, Nourriture/Pâtisserie ne sont pas activables dans ce pilote;
- réordonner les produits existants hors données d'exemple; mettre en vedette les offres réelles publiées dans un service actif. Les offres vedettes montent au début de leur service; l'ordre saisi est ensuite conservé. Dépublier l'offre la masque toujours même si elle reste marquée vedette.

Ordre de publication (à valider d'abord sur une base de préproduction) :
1. Vérifier que la base est bien celle d'AnbaLakay et que supabase-secteurs.sql, supabase-gestion.sql et les tables attendues existent. Appliquer une seule fois supabase-secteurs-mvp.sql, puis supabase-vitrine.sql. Aucune configuration Supabase Live n'a été modifiée pour le test.
2. Dans une préproduction, vérifier une session administrateur et un non-admin, image de bannière signée, création d'un service masqué, passage actif, ordre et mise en avant, puis faire une vérification du devis impression existant. La bannière haute est une image : préparer un visuel recadrable sur mobile. Les données de facturation et de clients ne sont pas touchées.
3. Brancher ces fichiers au site seulement une fois le schéma validé. Sans les migrations, la vitrine retombe sur le catalogue précédent/Impression et bannière par défaut; l'écran d'édition affiche un avertissement et ne fait pas de tentative d'écriture. Aucun nouveau prestataire, encaissement, domaine ni avis juridique n'est inclus.

Sécurité et retour arrière :
- Utilise les membres existants de anbalakay_admins, pas l'identité du navigateur comme autorité. Les visiteurs ne voient que les services actifs, produits publiés et l'objet actuellement sélectionné pour la bannière. Bucket privé, lien image signé 5 min; une ancienne URL déjà signée peut rester valide jusqu'à son expiration.
- Les anciennes bannières ne sont pas effacées automatiquement. Pour revenir au visuel de base : cliquer Revenir à la bannière par défaut. Pour désactiver une rubrique de test, la masquer; revenir au code précédent si besoin. Éviter de supprimer les nouvelles tables en présence de données : sauvegarder et consulter le journal des migrations d'abord.
- Tester en PostgreSQL jetable : Node avec @electric-sql/pglite 0.3.15 et tests/vitrine-db.cjs. Le test mobile Chromium tests/vitrine-browser.cjs simule Supabase et Storage; il ne vérifie pas l'installation distante ni les vraies clés.
