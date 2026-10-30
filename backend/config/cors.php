<?php

return [
    'paths' => ['api/*', 'api', 'scalar', 'scalar/*', 'sanctum/csrf-cookie'],
    'allowed_methods'   => ['*'],
    'allowed_origins'   => [
        'http://localhost:5173', 	// frontend dev
	'http://68.211.72.129', 	//:80 reverse proxy to frontend 
	//'https://68.211.72.129', // p
        //'http://localhost:8000', // b
    ],
    'allowed_origins_patterns' => [
        '/^https?:\/\/([a-z0-9-]+\.)?68.211.72.129$/',
    ],
    'allowed_headers'   => ['*'],
    'exposed_headers'   => [],
    'max_age'           => 3600,
    'supports_credentials' => false,
];

