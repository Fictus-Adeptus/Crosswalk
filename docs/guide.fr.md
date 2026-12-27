# Crosswalk · Guide en français

[Retour au projet](../README.md) · [Résultats](resultats.png) · [Thème sombre](nuit.png)

Décompressez le ZIP. Sous Windows avec Python 3.12, ouvrez **Crosswalk.bat** pour explorer les résultats et les boîtes sans téléchargement. Pour superposer les photos, fermez le serveur avec Ctrl+C puis ouvrez **Crosswalk_images.bat**. La première installation télécharge la base officielle et installe NumPy et OpenCV. Les silhouettes animées de l’accueil sont illustratives.

### Parcours de l'interface

Sur petit écran, utilisez **Réglages de l’inspection** pour afficher les contrôles de détection.

1. Ouvrez **Expériences et résultats** depuis l’accueil. Choisissez Penn→Fudan ou Fudan→Penn et Original ou CLAHE. Comparez l’AP50 et le rappel cibles, les références source et leur variation relative. Le curseur de rappel indique les précisions mesurées les plus proches ; les barres comparent l’effet du CLAHE et la matrice contient les huit expériences.
2. Dans **Inspection des images**, sélectionnez le détecteur, le domaine et l’image à l’aide de la colonne de gauche. Contrôlez les boîtes et le seuil visuel, puis observez les vrais positifs, faux positifs, faux négatifs et le rappel individuel dans l’inspecteur à droite (IoU ≥ 0,5). Seules les prédictions retenues au seuil de calibrage sont disponibles ; le seuil visuel ne modifie pas les métriques publiées. Utilisez −/+, glissez l’image zoomée, ou ouvrez la vue plein écran. Les flèches du clavier changent d’image lorsque la visionneuse a le focus ; les touches +/− modifient le zoom.
3. Ouvrez **Méthodologie** pour le protocole d’apprentissage, calibrage et évaluation et la référence des données.
4. Dans les vues Résultats et Inspection, **CSV** exporte la matrice (séparateur point-virgule) et **JSON** exporte l’intégralité des résultats, courbes, paramètres et prédictions.


## Recalcul facultatif

Fermez le serveur puis lancez `Recalculer.bat` pour installer PyTorch CPU et Ultralytics, récupérer les poids de YOLOv8n et recalculer les huit expériences. Les résultats publiés restent lisibles pendant le calcul. En cas d’interruption, utilisez `Recalculer.bat --resume` dans le terminal.

## Données

La collection originale Penn–Fudan compte 170 images et 345 piétons. Les masques distribués incluent aussi les petits piétons ou individus fortement occultés ajoutés après l'étude initiale, comme le précise le fichier `readme.txt` de l'archive. L'expérience utilise tous les identifiants des masques, soit 423 instances (263 Penn, 160 Fudan). Les boîtes sont dérivées directement des pixels.

- Dataset : [Penn-Fudan Database](https://www.cis.upenn.edu/~jshi/ped_html/), [archive officielle](https://www.cis.upenn.edu/~jshi/ped_html/PennFudanPed.zip).
- Publication originale : Liming Wang, Jianbo Shi, Gang Song et I-fan Shen, « Object Detection Combining Recognition and Segmentation », ACCV 2007. L’archive officielle contient son propre fichier `readme.txt`, respectant les droits des auteurs.
- Modèle profond : [Ultralytics YOLOv8](https://docs.ultralytics.com/models/yolov8/), [poids YOLOv8n COCO](https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8n.pt).

Si les fichiers locaux sont absents, télécharger l'archive officielle et la décompresser dans `data/PennFudanPed`, puis télécharger les poids dans `weights/yolov8n.pt`.
La commande `python setup_data.py --weights` effectue ces étapes. Les images restent la propriété de leurs auteurs et proviennent de leur site de recherche. Une distribution du code et des résultats peut laisser les images brutes et les visualisations dérivées hors de l'archive. Après téléchargement, `rebuild_overlays.py` reconstitue les images annotées à partir des prédictions enregistrées.
Les téléchargements sont comparés aux empreintes SHA-256 des fichiers utilisés lors de l’expérience. L’archive livrée contient les résultats numériques et les coordonnées des boîtes générées pour l’explorateur. Les images originales et les poids ne sont pas redistribués ; seuls les modes qui en ont besoin les téléchargent auprès des distributeurs d’origine.

## Protocole

Chaque sens possède un partage source aléatoire fixé par la graine 46 (60 % entraînement, 20 % calibrage, 20 % test). Le domaine cible reste intégralement hors entraînement et calibrage du sens considéré. HOG+SVM apprend des exemples positifs et négatifs sur la source, avec augmentation horizontale. YOLOv8n conserve ses poids préentraînés COCO et calibre ses seuils de détection sur la source. Le choix de taille de cellule HOG, de seuil de score, de NMS et de CLAHE s'effectue uniquement sur le lot de calibrage source. Les deux méthodes utilisent les mêmes partitions indépendantes.

Les fenêtres HOG mesurent 64 × 128 px, avec un pas de 8 px, un rapport d'échelle de 1,12, et une dimension maximale de l'image de 800 px. Les cellules 8 et 16 sont comparées. Le SVM linéaire utilise C=0,05 ; les positifs sont les recadrages des boîtes et les négatifs sont des fenêtres de faible recouvrement (IoU < 0,1). Les scores HOG sont collectés depuis −0,5, jusqu'à 3 000 candidats par image, et les seuils candidats sont −0,5, 0, 0,5, 1 et 1,5. YOLOv8n utilise des images de 640 px et la classe COCO « personne », collecte les scores dès 0,005 avec NMS préliminaire à 0,95 et compare les seuils 0,05, 0,15, 0,30, 0,50 et 0,70. Le NMS final compare 0,30, 0,50 et 0,65. Le CLAHE agit sur le canal L de Lab avec grille 8 × 8, et compare des limites de contraste 1,5 et 3,0. Les paramètres sont sélectionnés sur le F1 de calibrage, puis l'AP50 en cas d'égalité. Les opérations sont limitées à quatre threads CPU et les prédictions YOLO à poids fixes sont réutilisées dans la même exécution.

Les partitions effectivement évaluées contiennent 20 images Penn de test pour Penn→Fudan (74 images cibles) et 15 images Fudan de test pour Fudan→Penn (96 images cibles). Les 8 expériences calculées utilisent toutes les images du domaine cible.

L'AP@0,5 correspond à l'intégrale de l'enveloppe précision-rappel après appariement unique des boîtes à IoU ≥ 0,5. Le rappel opérationnel utilise le seuil de score sélectionné au calibrage. La perte relative est `(source - cible) / source` ; elle est indéfinie si la mesure source est nulle. Une valeur négative indique une amélioration lors du transfert.
