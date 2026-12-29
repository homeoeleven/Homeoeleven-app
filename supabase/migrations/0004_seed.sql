-- Clinic settings: one row, name only (no invented clinic details).
insert into public.clinic_settings default values;

-- Configurable labels (editable in Settings). These are dropdown choices only.
insert into public.option_lists(kind,label,sort_order) values
 ('potency','6C',1),('potency','30C',2),('potency','200C',3),('potency','1M',4),('potency','6X',5),('potency','12X',6),('potency','LM',7),('potency','Q',8),
 ('dosage_form','Globules',1),('dosage_form','Drops',2),('dosage_form','Tablets',3),('dosage_form','Liquid',4),('dosage_form','Powder',5),('dosage_form','Other',6),
 ('unit','mg',1),('unit','ml',2),('unit','grams',3),('unit','tablets',4),('unit','globules',5),('unit','bottles',6)
on conflict do nothing;

-- Initial 55 medicines: names exactly as supplied. No potency/price assigned.
insert into public.medicines(name) values
('Aconitum napellus 30'),('Aethusa cynapium'),('Allium Cepa'),('Aloe socotrina'),('Antimonium crudum'),
('Antimonium tartaricum'),('Apis mellifica'),('Arnica montana'),('Arsenicum album'),('Belladonna'),
('Berberis vulgaris'),('Borax veneta'),('Bryonia alba'),('Calcarea Carbonica'),('Calcarea Phosphorica'),
('Calendula officinalis'),('Carbo vegetabilis'),('Cina maritima'),('Cinchona officinalis'),('Colchicum autumnale'),
('Colocynthis'),('Conium maculatum'),('Drosera rotundifolia'),('Euphrasia officinalis'),('Gelsemium sempervirens'),
('Glonoinum'),('Hepar sulphuris calcareum'),('Hypericum perforatum'),('Ignatia amara'),('Ipecacuanha'),
('Iris versicolor'),('Kalium bichromicum'),('Kalium bromatum'),('Kalium sulphuricum'),('Lachesis mutus'),
('Ledum palustre'),('Mercurius solubilis'),('Natrium carbonicum'),('Natrium muriaticum'),('Natrium sulphuricum'),
('Nux vomica'),('Opium'),('Petroleum'),('Phosphorus'),('Pulsatila pratensis'),
('Rhus toxicodendron'),('Ruta graviolens'),('Sabina'),('Sepia officinalis'),('Silicea terra'),
('Spigelia anthelmia'),('Spongia tosta'),('Staphysagria'),('Sulphur'),('Thuja occidentalis')
on conflict (name) do nothing;
