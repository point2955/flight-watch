UPDATE modules SET config = json_set(config, '$.window', 360) WHERE json_extract(config, '$.window') = 300;
