#!/usr/bin/env python3
"""Bilan du suivi du chantier v2 : compte les 96 demandes R01 à R96 du cahier (sans les sous-lignes R07a–l ni la ligne X des
chantiers exclus) par statut, et réécrit le bloc « Synthèse » de chantier-v2/SUIVI.md. Usage : python3 tools/suivi_bilan.py"""
import collections, pathlib, re
p = pathlib.Path(__file__).resolve().parent.parent / 'chantier-v2' / 'SUIVI.md'
s = p.read_text(encoding='utf-8')
lignes = re.findall(r'^\| (R\d{2}) \| [^|]* \| ([^|]+?) \|', s, flags=re.M)
refs = [r for r, _ in lignes]
assert len(refs) == 96 and refs == [f'R{i:02d}' for i in range(1, 97)], f'{len(refs)} demandes au lieu de 96'
c = collections.Counter(st.strip() for _, st in lignes)
bloc = '<!-- synthese:debut (tools/suivi_bilan.py) -->\n**Synthèse (96 demandes R01 à R96, sans les sous-lignes R07a–l ni les chantiers exclus)** : ' + \
  ' · '.join(f'{st} : {n}' for st, n in sorted(c.items(), key=lambda x: -x[1])) + f' — total {sum(c.values())}\n<!-- synthese:fin -->'
s = re.sub(r'<!-- synthese:debut.*?synthese:fin -->', bloc, s, flags=re.S) if 'synthese:debut' in s else s.replace('\n| Réf. |', '\n' + bloc + '\n\n| Réf. |', 1)
p.write_text(s, encoding='utf-8'); print(bloc)
