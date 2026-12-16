UPDATE "shipments" AS shipment
SET "origin_province" = sample."origin_province",
    "destination_province" = sample."destination_province"
FROM "tenants" AS tenant,
     (VALUES
       ('MEX-PH-2026-1001', 'Metro Manila', 'Metro Manila'),
       ('MEX-PH-2026-1002', 'Metro Manila', 'Cebu'),
       ('MEX-PH-2026-1003', 'Metro Manila', 'Metro Manila'),
       ('MEX-PH-2026-1004', 'Metro Manila', 'Davao del Sur'),
       ('MEX-PH-2026-1005', 'Metro Manila', 'Laguna'),
       ('MEX-PH-2026-1006', 'Metro Manila', 'Bulacan'),
       ('MEX-PH-2026-1007', 'Cebu', 'Iloilo')
     ) AS sample("tracking_number", "origin_province", "destination_province")
WHERE shipment."tenant_id" = tenant."id"
  AND tenant."slug" = 'metroexpress-ph'
  AND shipment."tracking_number" = sample."tracking_number";
