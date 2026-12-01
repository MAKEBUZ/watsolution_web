import importlib.util,unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('plan',Path(__file__).with_name('plan-fixed-paid-import.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class PlanTest(unittest.TestCase):
 def test_fixed_scope_duplicate_and_simulation(self):
  people=[dict(id=1,subscriber_number='3',addressId=2)]
  row={'A8':'3','CE8':'PAGADO','CF8':'PAGADO PENDIENTE MULTA','CG8':'PAGADO'}
  paid,meters=m.plan([{}, {},row,row,{'A10':'999','CE10':'PAGADO'}],people)
  self.assertEqual(len(paid),2);self.assertEqual(len(meters),4)
  self.assertEqual([p['date'] for p in paid],['2026-09-30','2026-11-30'])
  for i in range(1,len(meters)):self.assertTrue(4<=round(meters[i]['value']-meters[i-1]['value'],2)<=20)
  self.assertEqual(m.plan([{}, {},row],people),m.plan([{}, {},row],people))
  query=m.sql([{}, {},row],people);self.assertIn("5000,0,5000,0,0,'PAID'",query);self.assertIn('SIMULADA',query)
if __name__=='__main__':unittest.main()
