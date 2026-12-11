"""Run with python3 tests/display_editor.py."""
import importlib.util,unittest
from pathlib import Path
s=importlib.util.spec_from_file_location('editor',Path(__file__).resolve().parents[1]/'tools/display-editor/server.py')
e=importlib.util.module_from_spec(s);s.loader.exec_module(e)
class EditorTests(unittest.TestCase):
 def test_every_display_screen_is_editable(self):
  self.assertEqual(len(e.SCREENS),15)
  for screen in e.SCREENS:
   css=e.compile_layout({screen:{'background':'#123456','regions':{'timer':{'x':3,'y':-2,'scale':1.2,'hidden':True}}}})
   self.assertIn('left:3vw',css);self.assertIn('visibility:hidden',css)
 def test_save_cannot_inject_css_or_target_operator_ui(self):
  for data in [{'operator':{}},{'Field:Timer':{'background':'red;display:none'}},{'Field:Timer':{'regions':{'body':{}}}},{'Field:Timer':{'regions':{'timer':{'x':float('nan')}}}}]:
   with self.assertRaises(ValueError):e.compile_layout(data)
 def test_text_alignment_styles_and_placeholders(self):
  css=e.compile_layout({'Field:Timer':{'texts':{'scheduled':'Start: {time}'},'regions':{'text:scheduled':{'align':'center','fontSize':2.4,'weight':'700','color':'#aabbcc'}}}})
  self.assertIn('text-align:center',css);self.assertIn('font-size:2.4vw',css)
  for data in [{'Field:Timer':{'texts':{'scheduled':'No timer'}}},{'Field:Timer':{'regions':{'timer':{'align':'justify;display:none'}}}}]:
   with self.assertRaises(ValueError):e.compile_layout(data)
if __name__=='__main__' :unittest.main()
