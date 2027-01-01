"""The starter projects' names, in the order setup makes them. The one list: starter.py, setup.py,
the Moxley home (home_data.py) and its start-up hook (home_context.py, through home_data.py) all
load this file by its path. Every match is on the exact name, never on a part of one.

NAMES       the folder names, which are also the project names and the task tags
SHOWN       the name a person reads in the Moxley home, only where it differs from the folder name
HOME_TABS   the add-on tab a starter project opens on when its project list entry has no `home:`
            line and that add-on is on
CHIEF       the starter project a person opens first, to ask for anything and to make projects
DECLINED    the file, in Moxley's run-state folder, that records a no to the CHIEF folder.
            hooks/front_desk.py writes it on that no, and starter.py then stops asking
"""
CHIEF = 'ChiefOfStaff'
NAMES = (CHIEF, 'Executive', 'Marketing')
SHOWN = {CHIEF: 'Chief of Staff'}
HOME_TABS = {'Marketing': 'marketing'}
DECLINED = ('front-desk', 'no-chief-of-staff')
