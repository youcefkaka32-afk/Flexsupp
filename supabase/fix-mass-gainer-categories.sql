-- =====================================================
-- Move Mass Gainer products out of 'protein' into 'Mass Gainer'
-- Safe to re-run in the Supabase SQL Editor.
-- =====================================================

INSERT INTO categories (id, name, slug, description, image, href)
VALUES (
  'Mass Gainer',
  'Mass Gainer',
  'Mass Gainer',
  'Formules hypercaloriques pour la prise de masse et le volume musculaire',
  '',
  '#productsSection'
)
ON CONFLICT (id) DO NOTHING;

UPDATE products
SET category = 'Mass Gainer',
    updated_at = now()
WHERE id IN (
  'jumbo-hardcore',
  'biotech-hyper-mass',
  'mutant-mass',
  'solid-mass',
  'life-pro-titan',
  'scitec-jumbo-green',
  'weider-mega-mass-4000',
  'critical-mass-banana',
  'applied-beef-mass-gainer'
)
AND category <> 'Mass Gainer';
