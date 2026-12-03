#!/usr/bin/env python3
"""Restauration d'une sauvegarde (dossier donnees/ du dépôt privé lartbo-matrice-backup) dans une base PostgreSQL ISOLÉE
(chantier v2, §18). Jamais sur la production : l'adresse de la base est demandée explicitement et refusée si elle désigne le
projet de production. Les tables doivent exister (migrations appliquées dans l'ordre sur la base isolée).

Usage : python3 tools/restaurer_sauvegarde.py <dossier donnees/> <commande psql…>
  ex. python3 tools/restaurer_sauvegarde.py ~/lartbo-matrice-backup/donnees sudo -u postgres psql -d restauration_essai
Effet : chaque fichier <table>.json est inséré dans la table du même nom (déclencheurs et contrôles de clés étrangères suspendus
pendant le chargement, rétablis ensuite), puis le nombre de lignes de chaque table est comparé au fichier.
"""
import json, pathlib, subprocess, sys

PROD = "ypvvjoqhzddzbmerypdc"
if len(sys.argv) < 3: sys.exit(__doc__)
dossier, psql = pathlib.Path(sys.argv[1]), sys.argv[2:]
if any(PROD in a for a in psql): sys.exit("Refusé : restauration sur la production interdite (base isolée seulement).")
fichiers = sorted(dossier.glob("*.json"))
if not fichiers: sys.exit(f"Aucun fichier .json dans {dossier}")
sql = ["begin;", "set session_replication_role = replica;"]   # déclencheurs (journal, gardes) et clés étrangères suspendus
attendu = {}
for f in fichiers:
    t, lignes = f.stem, json.loads(f.read_text(encoding="utf-8"))
    attendu[t] = len(lignes)
    if not lignes: continue
    texte = json.dumps(lignes, ensure_ascii=False); d = "$restau$"
    while d in texte: d = d[:-1] + "x$"
    sql.append(f"insert into public.{json.dumps(t)} select * from jsonb_populate_recordset(null::public.{json.dumps(t)}, {d}{texte}{d}::jsonb);")
sql += ["set session_replication_role = origin;", "commit;"]
r = subprocess.run(psql + ["-X", "-q", "-v", "ON_ERROR_STOP=1"], input="\n".join(sql), text=True, capture_output=True)
if r.returncode: sys.exit("Restauration interrompue (rien n'est gardé) : " + r.stderr.strip()[:500])
ko = 0
for t, n in attendu.items():
    c = subprocess.run(psql + ["-X", "-t", "-A", "-c", f'select count(*) from public."{t}"'], text=True, capture_output=True)
    got = int(c.stdout.strip() or -1) if c.returncode == 0 else -1
    print(f"{'OK ' if got == n else 'ÉCART'} {t} : {got} / {n}"); ko += got != n
print("BILAN restauration :", "toutes les tables sont complètes" if not ko else f"{ko} table(s) en écart")
sys.exit(1 if ko else 0)
