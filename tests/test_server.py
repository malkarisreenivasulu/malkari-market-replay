import importlib.util
import json
import unittest
import threading
import http.client
from functools import partial
from unittest.mock import patch, MagicMock
from pathlib import Path
spec = importlib.util.spec_from_file_location('serve', Path(__file__).resolve().parent.parent / 'scripts/serve.py')
serve = importlib.util.module_from_spec(spec)
spec.loader.exec_module(serve)

class ReviewTests(unittest.TestCase):
    def fixture(self):
        return {'version': 1, 'scope': 'observations-only', 'symbol': 'DEMO', 'cutoff': 1796010300000, 'evidence': [{'id': 'obs:e1', 'ts': 1796010299000, 'kind': 'spread', 'title': 'Spread widened', 'detail': 'From 1 to 3 INR'}], 'journal': {'private': 'not forwarded'}}
    def test_packet_omits_private_fields(self):
        self.assertNotIn('journal', serve.packet(self.fixture()))
    def test_future_evidence_rejected(self):
        p = self.fixture()
        p['evidence'][0]['ts'] = p['cutoff'] + 1
        with self.assertRaises(ValueError): serve.packet(p)
    def test_unknown_citation_rejected(self):
        with self.assertRaises(ValueError): serve.checked_review({'summary':'x', 'findings':[{'text':'x', 'evidenceIds':['future']}]}, {'obs:e1'})
    def test_local_model_roundtrip(self):
        reply = {'summary': 'Observed changes only', 'findings':[{'text':'The displayed spread increased.', 'evidenceIds':['obs:e1']}]}
        response = MagicMock()
        response.__enter__.return_value.read.return_value = json.dumps({'message': {'content': json.dumps(reply)}}).encode()
        with patch.object(serve.urllib.request, 'build_opener') as opener:
            opener.return_value.open.return_value = response
            self.assertEqual(serve.generate(self.fixture()), reply)
            req = opener.return_value.open.call_args.args[0]
            self.assertEqual(req.full_url, 'http://127.0.0.1:11434/api/chat')
            self.assertNotIn('private', req.data.decode())
    def test_no_evidence_requires_no_model(self):
        p = self.fixture(); p['evidence'] = []
        with patch.object(serve.urllib.request, 'build_opener') as opener:
            self.assertEqual(serve.generate(p)['findings'], [])
            opener.assert_not_called()
    def test_bad_model_structure_rejected(self):
        for value in [None, {'summary':'', 'findings':[]}, {'summary':'x', 'findings':[{'text':'x', 'evidenceIds':[]}]}]:
            with self.assertRaises(ValueError): serve.checked_review(value, {'obs:e1'})
class HTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = serve.ThreadingHTTPServer(('127.0.0.1', 0), partial(serve.Handler, directory=str(serve.ROOT)))
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown(); cls.server.server_close(); cls.thread.join(timeout=2)
    def post(self, value, path='/api/review', origin=None):
        c = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=3)
        headers = {'Content-Type':'application/json'}
        if origin: headers['Origin'] = origin
        c.request('POST', path, json.dumps(value), headers)
        r = c.getresponse(); result = (r.status, json.loads(r.read())); c.close(); return result
    def test_http_rejects_cross_origin(self):
        self.assertEqual(self.post({}, origin='https://unrelated.example')[0], 403)
    def test_http_rejects_unsupported_packet(self):
        self.assertEqual(self.post({})[0], 400)
        self.assertEqual(self.post({}, path='/api/orders')[0], 404)
    def test_http_valid_response(self):
        result = {'summary':'Controlled adapter test', 'findings':[]}
        with patch.object(serve, 'generate', return_value=result):
            self.assertEqual(self.post(ReviewTests().fixture()), (200, result))
    def test_http_model_unavailable_is_nonfatal(self):
        with patch.object(serve, 'generate', side_effect=serve.urllib.error.URLError('offline')):
            status, body = self.post(ReviewTests().fixture())
            self.assertEqual(status, 503)
            self.assertIn('Deterministic replay', body['error'])

if __name__ == '__main__': unittest.main()
