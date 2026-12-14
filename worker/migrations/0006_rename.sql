UPDATE modules SET mail = json_set(mail, '$.sender_name', 'SKUMA FLIGHTS') WHERE json_extract(mail, '$.sender_name') = '機票監控';
