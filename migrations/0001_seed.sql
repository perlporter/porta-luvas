INSERT INTO vehicles (id, name) VALUES ('default', 'C4 Picasso');
--> statement-breakpoint
INSERT INTO maintenance_plans (id, vehicle_id, name, interval_km, interval_months) VALUES
('oil', 'default', 'Óleo e filtro de óleo', 10000, 12),
('air-filter', 'default', 'Filtro de ar', 20000, 24),
('cabin-filter', 'default', 'Filtro de cabine', 15000, 12),
('fuel-filter', 'default', 'Filtro de combustível', 20000, 24),
('spark-plugs', 'default', 'Velas', 40000, 48),
('brake-fluid', 'default', 'Fluido de freio', NULL, 24),
('coolant', 'default', 'Fluido de arrefecimento', 60000, 48),
('gearbox-fluid', 'default', 'Fluido do câmbio automático', 60000, 48),
('accessory-belt', 'default', 'Correia de acessórios', 60000, 48),
('timing-belt', 'default', 'Correia dentada', 60000, 60),
('tire-rotation', 'default', 'Rodízio de pneus', 10000, NULL),
('alignment', 'default', 'Alinhamento e balanceamento', 10000, 12),
('battery', 'default', 'Bateria', NULL, 36);
