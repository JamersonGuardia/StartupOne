-- GERADO por scripts/generate-seed.mjs a partir de data/vehicles/*.json.
-- Não editar à mão. Dados fictícios: sem PII.

insert into public.organizations (kind, attestor_type, legal_name, display_name, cnpj, city, state, status) values
  ('platform', null, 'Lastro', 'Lastro', null, '', '', 'active'),
  ('workshop', 'independent_workshop', 'Oficina Demonstração Ltda', 'Oficina Demonstração', '11222333000181', 'Americana', 'SP', 'active'),
  ('dealer', 'reseller', 'Revenda Demonstração Ltda', 'Revenda Demonstração', '44555666000172', 'Americana', 'SP', 'active');

-- Volkswagen T-Cross Comfortline (BRA0S17)
insert into public.vehicles (vin, plate, make, model, model_year, color) values
  ('9BWZZZ377VT004251', 'BRA0S17', 'Volkswagen', 'T-Cross Comfortline', 2023, 'Cinza Platinum');

insert into public.vehicle_events (id, vin, event_type, service_type, service_date, recorded_at, odometer_km, attestor_type, attestor_name, source_channel, description, service_items, next_service_km) values
  ('442ed4f5-b6fd-83c1-a969-e0c0a5cb9078', '9BWZZZ377VT004251', 'initial_registration', null, '2023-03-10', '2023-03-10T09:14:00-03:00', 0, 'dealership', 'Concessionária AutoPrime VW', 'seed', 'Registro inicial do veículo zero-quilômetro na concessionária.', '{}'::text[], null),
  ('1f2433e9-6b52-8b28-b993-715d4b4e1cdf', '9BWZZZ377VT004251', 'service', 'scheduled_maintenance', '2024-03-05', '2024-03-05T10:42:00-03:00', 10240, 'dealership', 'Concessionária AutoPrime VW', 'seed', 'Revisão de 1 ano / 10.000 km: troca de óleo e filtros, inspeção geral.', array['oil_and_filter', 'air_filter']::text[], null),
  ('cc6ef3f8-8e3e-848d-af7d-ead45b7eb0a1', '9BWZZZ377VT004251', 'service', 'scheduled_maintenance', '2025-02-20', '2025-02-21T14:07:00-03:00', 20180, 'independent_workshop', 'Oficina Roda Viva', 'seed', 'Revisão de 2 anos / 20.000 km: óleo, filtros, alinhamento e balanceamento.', array['oil_and_filter', 'brake_fluid', 'alignment']::text[], 40000);

-- Chevrolet Onix LTZ 1.4 (ABC1234)
insert into public.vehicles (vin, plate, make, model, model_year, color) values
  ('9BGRD08X04G117974', 'ABC1234', 'Chevrolet', 'Onix LTZ 1.4', 2018, 'Branco Summit');

insert into public.vehicle_events (id, vin, event_type, service_type, service_date, recorded_at, odometer_km, attestor_type, attestor_name, source_channel, description, service_items, next_service_km) values
  ('2b9303d5-3222-8411-aeb1-63bff8d37eaa', '9BGRD08X04G117974', 'initial_registration', null, '2018-06-15', '2018-06-15T09:14:00-03:00', 0, 'dealership', 'Concessionária Vector Chevrolet', 'seed', 'Registro inicial do veículo zero-quilômetro na concessionária.', '{}'::text[], null),
  ('ed2de128-00f1-8f81-93d2-0489c3f966d5', '9BGRD08X04G117974', 'service', 'scheduled_maintenance', '2019-06-20', '2019-06-20T10:42:00-03:00', 14350, 'dealership', 'Concessionária Vector Chevrolet', 'seed', 'Revisão de 1 ano: troca de óleo e filtros, verificação de freios.', array['oil_and_filter', 'air_filter']::text[], null),
  ('26d432f2-8fac-8704-bf50-29e090ce34c9', '9BGRD08X04G117974', 'service', 'oil_change', '2020-07-02', '2020-07-03T14:07:00-03:00', 27900, 'independent_workshop', 'Oficina Mecânica Central', 'seed', 'Troca de óleo e filtro de óleo fora da rede autorizada.', array['oil_and_filter']::text[], null),
  ('0cf218b9-f028-8af9-9154-85137529e0b1', '9BGRD08X04G117974', 'service', 'brakes', '2021-08-11', '2021-08-11T16:35:00-03:00', 42750, 'independent_workshop', 'Oficina Mecânica Central', 'seed', 'Substituição de pastilhas e discos dianteiros; fluido de freio novo.', array['brake_pads']::text[], null),
  ('42b74be1-0520-8ba7-987e-6feb5abd5d25', '9BGRD08X04G117974', 'ownership_transfer', null, '2021-09-15', '2021-09-16T11:26:00-03:00', 44100, 'registry', 'Detran-SP · Vistoria de transferência', 'seed', 'Transferência de propriedade registrada, com vistoria e leitura de odômetro.', '{}'::text[], null),
  ('08551939-bd4c-8b59-8654-773c1bf9d43d', '9BGRD08X04G117974', 'service', 'tires', '2022-09-30', '2022-10-01T15:51:00-03:00', 58200, 'independent_workshop', 'Pneus & Cia', 'seed', 'Troca dos quatro pneus; alinhamento e balanceamento.', array['tires', 'alignment']::text[], null),
  ('1db02811-6d39-819d-b7b4-9ee8fa7354ea', '9BGRD08X04G117974', 'service', 'suspension', '2023-10-14', '2023-10-14T08:58:00-03:00', 71400, 'independent_workshop', 'Oficina Mecânica Central', 'seed', 'Substituição de amortecedores dianteiros e bieletas.', array['shock_absorbers']::text[], null),
  ('bbf0f280-fa1a-8516-a52f-08f846d030e6', '9BGRD08X04G117974', 'service', 'electrical', '2024-11-08', '2024-11-09T13:23:00-03:00', 84100, 'independent_workshop', 'Auto Elétrica Farol Norte', 'seed', 'Substituição da bateria e revisão do alternador.', array['battery']::text[], null),
  ('e7c8f947-48cc-89e6-b68a-a9bc8a179dca', '9BGRD08X04G117974', 'service', 'scheduled_maintenance', '2026-01-17', '2026-01-17T17:09:00-03:00', 95350, 'independent_workshop', 'Oficina Mecânica Central', 'seed', 'Revisão completa: óleo, filtros, correia dentada e velas.', array['oil_and_filter', 'timing_belt', 'spark_plugs']::text[], 105000);

insert into public.recalls (id, vin, code, announced_at, system, description, status, resolved_by_event_id) values
  ('rich-recall-1', '9BGRD08X04G117974', 'RCL-2021-0413', '2021-05-04', 'Airbag do motorista', 'Possível falha no acionamento do airbag do motorista em caso de colisão frontal. Reparo gratuito na rede autorizada.', 'pending', null);

-- Renault Sandero Expression 1.6 (XYZ9A87)
insert into public.vehicles (vin, plate, make, model, model_year, color) values
  ('93YLSR7UHFJ123456', 'XYZ9A87', 'Renault', 'Sandero Expression 1.6', 2015, 'Vermelho Vivo');

insert into public.vehicle_events (id, vin, event_type, service_type, service_date, recorded_at, odometer_km, attestor_type, attestor_name, source_channel, description, service_items, next_service_km) values
  ('ec494016-2ae1-8801-b5fd-cca7b62f9917', '93YLSR7UHFJ123456', 'initial_registration', null, '2015-04-08', '2015-04-08T09:14:00-03:00', 0, 'dealership', 'Concessionária Rota Renault', 'seed', 'Registro inicial do veículo zero-quilômetro na concessionária.', '{}'::text[], null),
  ('5cf36646-d7a0-88b4-9f65-fe5b1b449163', '93YLSR7UHFJ123456', 'service', 'scheduled_maintenance', '2017-05-19', '2017-05-19T10:42:00-03:00', 30150, 'dealership', 'Concessionária Rota Renault', 'seed', 'Revisão de 30.000 km: óleo, filtros e correia do alternador.', array['oil_and_filter', 'air_filter']::text[], null),
  ('279efa09-efc4-840b-9bc9-bbe5b82ef1ac', '93YLSR7UHFJ123456', 'service', 'scheduled_maintenance', '2019-06-27', '2019-06-27T14:07:00-03:00', 61300, 'independent_workshop', 'Oficina do Bairro', 'seed', 'Revisão de 60.000 km: óleo, filtros, velas e fluido de arrefecimento.', array['oil_and_filter', 'spark_plugs', 'coolant']::text[], null),
  ('0141b9bb-96de-8f55-b809-b5a35a760272', '93YLSR7UHFJ123456', 'service', 'brakes', '2021-03-12', '2021-03-12T16:35:00-03:00', 88500, 'independent_workshop', 'Oficina do Bairro', 'seed', 'Troca de pastilhas traseiras e revisão do freio de estacionamento.', array['brake_pads']::text[], null),
  ('9b7ae462-8fe2-83ea-948b-6f909544e777', '93YLSR7UHFJ123456', 'ownership_transfer', null, '2021-06-20', '2021-06-21T11:26:00-03:00', 90100, 'registry', 'Detran-MG · Vistoria de transferência', 'seed', 'Transferência de propriedade registrada, com vistoria e leitura de odômetro.', '{}'::text[], null),
  ('37138216-5a96-8d21-ac00-ba808b8e4a26', '93YLSR7UHFJ123456', 'service', 'oil_change', '2022-08-04', '2023-06-10T15:51:00-03:00', 52000, 'independent_workshop', 'Auto Center Estrada Real', 'seed', 'Troca de óleo e filtro antes de anúncio de venda.', array['oil_and_filter']::text[], null),
  ('7eda9cf6-9b80-8877-b820-bbc52ad08199', '93YLSR7UHFJ123456', 'service', 'tires', '2023-02-15', '2023-02-16T08:58:00-03:00', 58600, 'independent_workshop', 'Auto Center Estrada Real', 'seed', 'Troca de dois pneus dianteiros e balanceamento.', array['tires', 'alignment']::text[], 68000),
  ('747e32e3-ec94-8cc9-b10b-592e5f3d90f4', '93YLSR7UHFJ123456', 'ownership_transfer', null, '2023-03-01', '2023-03-02T13:23:00-03:00', 59000, 'registry', 'Detran-MG · Vistoria de transferência', 'seed', 'Transferência de propriedade registrada, com vistoria e leitura de odômetro.', '{}'::text[], null);

insert into public.recalls (id, vin, code, announced_at, system, description, status, resolved_by_event_id) values
  ('rb-recall-1', '93YLSR7UHFJ123456', 'RCL-2018-0177', '2018-02-19', 'Fixação do banco traseiro', 'Parafusos de fixação do banco traseiro podem apresentar folga. Reparo gratuito na rede autorizada.', 'resolved', '279efa09-efc4-840b-9bc9-bbe5b82ef1ac');
