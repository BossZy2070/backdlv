const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

const user = require('./api/user');
const rider = require('./api/rider');
const search = require('./api/search');
const shipment = require('./api/shipment');
const user_home = require('./api/user_home');
const detail = require('./api/detail');
const profile = require('./api/profile');
const address = require('./api/address');
const app = express();

// ใช้ middleware
app.use(cors());
app.use(bodyParser.text());
app.use(bodyParser.json());


app.use("/user", user);
app.use("/rider", rider);
app.use("/search", search);
app.use("/shipment", shipment);
app.use("/user_home", user_home);
app.use("/detail", detail);
app.use("/profile", profile);
app.use("/address", address);

app.use(express.static('public'));


app.use((err, req, res, next) => {
	console.error('Unhandled error:', err);
	// If the client expects JSON, return JSON
	const acceptsJson = (req.headers.accept && req.headers.accept.indexOf('application/json') !== -1) || req.xhr;
	if (acceptsJson) {
		res.status(err.status || 500).json({ error: err.message || 'Server error' });
	} else {
		res.status(err.status || 500).send(err.message || 'Server error');
	}
});

module.exports = app;
